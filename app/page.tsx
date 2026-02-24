'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { VscTerminal, VscSend, VscAdd, VscTrash, VscCopy, VscCheck, VscChevronLeft, VscChevronRight, VscCode, VscWarning, VscInfo, VscLightbulb } from 'react-icons/vsc'
import { FiMenu, FiX, FiClock, FiLoader } from 'react-icons/fi'

// ─── Constants ───────────────────────────────────────────────────────────────

const AGENT_ID = '699d8b84e92f677846f3208a'
const STORAGE_KEY = 'packetforge_conversations'

const QUICK_PROMPTS = [
  { label: 'Generate netfilter hook module', prompt: 'Generate a complete netfilter hook kernel module for intercepting and inspecting IP packets' },
  { label: 'Explain sk_buff structure', prompt: 'Explain the sk_buff structure in Linux kernel networking, including key fields for packet inspection' },
  { label: '160-byte fragmentation logic', prompt: 'Write kernel C code to fragment IP packet payloads into 160-byte packets with sequencing headers' },
  { label: 'Reassembly with sequence tracking', prompt: 'Write kernel C code for reassembling 160-byte fragmented packets using sequence number tracking' },
]

const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'sample-1',
    title: 'Netfilter hook module generation',
    messages: [
      { id: 's1m1', role: 'user', content: 'Generate a netfilter hook module for packet interception', timestamp: Date.now() - 3600000 },
      {
        id: 's1m2', role: 'assistant', content: '',
        parsedResponse: {
          response_type: 'code_generation',
          title: 'Netfilter Hook Module for Packet Interception',
          content: '## Overview\n\nThis module registers a netfilter hook at `NF_INET_PRE_ROUTING` to intercept incoming IP packets.\n\n```c\n#include <linux/module.h>\n#include <linux/kernel.h>\n#include <linux/netfilter.h>\n#include <linux/netfilter_ipv4.h>\n#include <linux/ip.h>\n#include <linux/tcp.h>\n\nstatic struct nf_hook_ops nfho;\n\nstatic unsigned int hook_func(\n    void *priv,\n    struct sk_buff *skb,\n    const struct nf_hook_state *state)\n{\n    struct iphdr *iph;\n    if (!skb) return NF_ACCEPT;\n    \n    iph = ip_hdr(skb);\n    printk(KERN_INFO \"PacketForge: src=%pI4 dst=%pI4 proto=%u\\n\",\n           &iph->saddr, &iph->daddr, iph->protocol);\n    \n    return NF_ACCEPT;\n}\n\nstatic int __init hook_init(void) {\n    nfho.hook = hook_func;\n    nfho.hooknum = NF_INET_PRE_ROUTING;\n    nfho.pf = PF_INET;\n    nfho.priority = NF_IP_PRI_FIRST;\n    nf_register_net_hook(&init_net, &nfho);\n    printk(KERN_INFO \"PacketForge: hook registered\\n\");\n    return 0;\n}\n\nstatic void __exit hook_exit(void) {\n    nf_unregister_net_hook(&init_net, &nfho);\n    printk(KERN_INFO \"PacketForge: hook removed\\n\");\n}\n\nmodule_init(hook_init);\nmodule_exit(hook_exit);\nMODULE_LICENSE(\"GPL\");\n```\n\n### Makefile\n\n```makefile\nobj-m += packet_hook.o\n\nall:\n\tmake -C /lib/modules/$(shell uname -r)/build M=$(PWD) modules\n\nclean:\n\tmake -C /lib/modules/$(shell uname -r)/build M=$(PWD) clean\n```',
          kernel_version_notes: 'This uses nf_register_net_hook() which is available in kernel 4.13+. For older kernels, use nf_register_hook() instead.',
          warnings: 'Avoid calling printk in high-throughput paths as it can cause performance degradation. Use rate-limited logging (printk_ratelimited) in production.',
          related_topics: 'sk_buff payload extraction, TCP header parsing, packet filtering by port, netfilter hook priorities'
        },
        timestamp: Date.now() - 3500000
      }
    ],
    createdAt: Date.now() - 3600000,
    updatedAt: Date.now() - 3500000,
    sessionId: 'sample-session-1'
  },
  {
    id: 'sample-2',
    title: 'sk_buff structure deep dive',
    messages: [
      { id: 's2m1', role: 'user', content: 'Explain the sk_buff structure', timestamp: Date.now() - 7200000 },
      {
        id: 's2m2', role: 'assistant', content: '',
        parsedResponse: {
          response_type: 'explanation',
          title: 'Understanding sk_buff (Socket Buffer)',
          content: '## What is sk_buff?\n\nThe `sk_buff` structure is the fundamental data structure for network packet representation in the Linux kernel. Every packet flowing through the kernel networking stack is wrapped in an `sk_buff`.\n\n### Key Fields\n\n- **`head`** - Start of the allocated buffer\n- **`data`** - Start of the actual packet data\n- **`tail`** - End of the packet data\n- **`end`** - End of the allocated buffer\n- **`len`** - Length of the actual data\n- **`protocol`** - Packet protocol (ETH_P_IP, etc.)\n- **`transport_header`** - Offset to transport layer header\n- **`network_header`** - Offset to network layer header\n\n### Accessing IP Header\n\n```c\nstruct iphdr *iph = ip_hdr(skb);\nunsigned int src_ip = ntohl(iph->saddr);\nunsigned int dst_ip = ntohl(iph->daddr);\n```\n\n### Accessing Payload\n\n```c\nunsigned char *payload;\nunsigned int payload_len;\n\npayload = skb->data + (iph->ihl * 4);\npayload_len = ntohs(iph->tot_len) - (iph->ihl * 4);\n```',
          kernel_version_notes: 'sk_buff layout is stable across kernel versions. The accessor macros (ip_hdr, tcp_hdr) are preferred over direct field access.',
          warnings: 'Never modify sk_buff data without first calling skb_make_writable() or pskb_may_pull() to ensure the data is in linear memory.',
          related_topics: 'pskb_may_pull, skb_linearize, payload extraction, packet cloning with skb_clone'
        },
        timestamp: Date.now() - 7100000
      }
    ],
    createdAt: Date.now() - 7200000,
    updatedAt: Date.now() - 7100000,
    sessionId: 'sample-session-2'
  }
]

// ─── Types ───────────────────────────────────────────────────────────────────

interface ParsedResponse {
  response_type: string
  title: string
  content: string
  kernel_version_notes: string
  warnings: string
  related_topics: string
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  parsedResponse?: ParsedResponse
  timestamp: number
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  createdAt: number
  updatedAt: number
  sessionId: string
}

// ─── Amber glow style ───────────────────────────────────────────────────────

const amberGlow: React.CSSProperties = {
  textShadow: '0 0 8px hsla(40, 100%, 50%, 0.3)'
}

const amberGlowStrong: React.CSSProperties = {
  textShadow: '0 0 12px hsla(40, 100%, 50%, 0.5)'
}

// ─── Helper: Generate unique ID ──────────────────────────────────────────────

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
}

// ─── LocalStorage helpers ────────────────────────────────────────────────────

function loadConversations(): Conversation[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveConversations(convos: Conversation[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(convos))
  } catch {
    // Storage full or unavailable
  }
}

// ─── CodeBlock Component ─────────────────────────────────────────────────────

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const success = await copyToClipboard(code)
    if (success) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="my-3 border border-border">
      <div className="flex items-center justify-between px-3 py-1.5 bg-muted border-b border-border">
        <div className="flex items-center gap-2">
          <VscCode className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground font-mono tracking-wider uppercase">{language || 'code'}</span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-0.5"
          aria-label="Copy code"
        >
          {copied ? (
            <><VscCheck className="w-3.5 h-3.5" /><span>copied</span></>
          ) : (
            <><VscCopy className="w-3.5 h-3.5" /><span>copy</span></>
          )}
        </button>
      </div>
      <div className="p-3 bg-background overflow-x-auto">
        <pre className="text-xs font-mono leading-relaxed whitespace-pre text-foreground" style={amberGlow}>
          <code>{code}</code>
        </pre>
      </div>
    </div>
  )
}

// ─── Markdown Renderer ───────────────────────────────────────────────────────

function formatInline(text: string): React.ReactNode {
  // Handle **bold**, `inline code`, and [links](url)
  const parts: React.ReactNode[] = []
  let remaining = text
  let keyIdx = 0

  while (remaining.length > 0) {
    // Check for inline code
    const codeMatch = remaining.match(/^(.*?)`([^`]+)`(.*)$/)
    if (codeMatch) {
      if (codeMatch[1]) {
        parts.push(...formatBoldAndLinks(codeMatch[1], keyIdx))
        keyIdx += 10
      }
      parts.push(
        <code key={`ic-${keyIdx++}`} className="px-1.5 py-0.5 bg-muted text-secondary-foreground text-xs font-mono border border-border">
          {codeMatch[2]}
        </code>
      )
      remaining = codeMatch[3]
      continue
    }
    // No more inline code, process bold and links
    parts.push(...formatBoldAndLinks(remaining, keyIdx))
    break
  }

  return parts.length === 1 ? parts[0] : <>{parts}</>
}

function formatBoldAndLinks(text: string, baseKey: number): React.ReactNode[] {
  const parts: React.ReactNode[] = []
  const boldLinkRegex = /(\*\*(.*?)\*\*|\[(.*?)\]\((.*?)\))/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = boldLinkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    if (match[2] !== undefined) {
      // Bold
      parts.push(<strong key={`b-${baseKey++}`} className="font-semibold">{match[2]}</strong>)
    } else if (match[3] !== undefined && match[4] !== undefined) {
      // Link
      parts.push(
        <a key={`l-${baseKey++}`} href={match[4]} target="_blank" rel="noopener noreferrer" className="underline text-primary hover:text-foreground transition-colors">
          {match[3]}
        </a>
      )
    }
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  if (parts.length === 0) parts.push(text)
  return parts
}

function MarkdownRenderer({ text }: { text: string }) {
  if (!text) return null

  const elements: React.ReactNode[] = []
  const lines = text.split('\n')
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Check for code block
    if (line.trimStart().startsWith('```')) {
      const lang = line.trimStart().slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      i++ // skip closing ```
      elements.push(<CodeBlock key={`cb-${i}`} code={codeLines.join('\n')} language={lang} />)
      continue
    }

    // Headers
    if (line.startsWith('### ')) {
      elements.push(<h4 key={`h4-${i}`} className="font-semibold text-sm mt-4 mb-1.5 text-foreground" style={amberGlowStrong}>{formatInline(line.slice(4))}</h4>)
      i++
      continue
    }
    if (line.startsWith('## ')) {
      elements.push(<h3 key={`h3-${i}`} className="font-semibold text-base mt-4 mb-1.5 text-foreground" style={amberGlowStrong}>{formatInline(line.slice(3))}</h3>)
      i++
      continue
    }
    if (line.startsWith('# ')) {
      elements.push(<h2 key={`h2-${i}`} className="font-bold text-lg mt-5 mb-2 text-foreground" style={amberGlowStrong}>{formatInline(line.slice(2))}</h2>)
      i++
      continue
    }

    // Unordered list
    if (line.startsWith('- ') || line.startsWith('* ')) {
      elements.push(<li key={`ul-${i}`} className="ml-4 list-disc text-sm leading-relaxed">{formatInline(line.slice(2))}</li>)
      i++
      continue
    }

    // Ordered list
    if (/^\d+\.\s/.test(line)) {
      elements.push(<li key={`ol-${i}`} className="ml-4 list-decimal text-sm leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>)
      i++
      continue
    }

    // Empty line
    if (!line.trim()) {
      elements.push(<div key={`sp-${i}`} className="h-2" />)
      i++
      continue
    }

    // Regular paragraph
    elements.push(<p key={`p-${i}`} className="text-sm leading-relaxed">{formatInline(line)}</p>)
    i++
  }

  return <div className="space-y-1">{elements}</div>
}

// ─── Typing Indicator ────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <div className="w-7 h-7 flex-shrink-0 flex items-center justify-center bg-primary text-primary-foreground">
        <VscTerminal className="w-4 h-4" />
      </div>
      <div className="bg-card border border-border px-4 py-3">
        <div className="flex items-center gap-1">
          <span className="text-sm font-mono text-foreground" style={amberGlow}>processing</span>
          <span className="inline-block w-2 h-4 bg-foreground animate-pulse" style={{ animationDuration: '0.7s' }} />
        </div>
      </div>
    </div>
  )
}

// ─── Agent Response ──────────────────────────────────────────────────────────

function AgentResponse({ parsed, onTopicClick }: { parsed: ParsedResponse; onTopicClick: (topic: string) => void }) {
  const title = parsed?.title || ''
  const content = parsed?.content || ''
  const warnings = parsed?.warnings || ''
  const kernelNotes = parsed?.kernel_version_notes || ''
  const relatedTopics = parsed?.related_topics || ''
  const responseType = parsed?.response_type || ''

  const topics = relatedTopics
    ? relatedTopics.split(',').map(t => t.trim()).filter(Boolean)
    : []

  return (
    <div className="space-y-3">
      {/* Response type badge */}
      {responseType && (
        <span className="inline-block px-2 py-0.5 text-xs font-mono uppercase tracking-widest bg-secondary text-secondary-foreground border border-border">
          {responseType.replace(/_/g, ' ')}
        </span>
      )}

      {/* Title */}
      {title && (
        <h3 className="text-base font-semibold text-foreground" style={amberGlowStrong}>{title}</h3>
      )}

      {/* Main content */}
      {content && <MarkdownRenderer text={content} />}

      {/* Kernel version notes */}
      {kernelNotes && (
        <div className="flex gap-2.5 p-3 bg-secondary border border-border mt-3">
          <VscInfo className="w-4 h-4 flex-shrink-0 text-primary mt-0.5" />
          <div>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground block mb-1">kernel compatibility</span>
            <p className="text-sm text-secondary-foreground leading-relaxed">{kernelNotes}</p>
          </div>
        </div>
      )}

      {/* Warnings */}
      {warnings && (
        <div className="flex gap-2.5 p-3 border border-border mt-3" style={{ backgroundColor: 'hsla(0, 100%, 50%, 0.06)', borderColor: 'hsla(0, 100%, 50%, 0.3)' }}>
          <VscWarning className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: 'hsl(0, 100%, 60%)' }} />
          <div>
            <span className="text-xs font-mono uppercase tracking-widest block mb-1" style={{ color: 'hsl(0, 100%, 60%)' }}>warning</span>
            <p className="text-sm leading-relaxed" style={{ color: 'hsl(0, 80%, 70%)' }}>{warnings}</p>
          </div>
        </div>
      )}

      {/* Related topics */}
      {topics.length > 0 && (
        <div className="mt-3 pt-3 border-t border-border">
          <div className="flex items-center gap-1.5 mb-2">
            <VscLightbulb className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">related topics</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {topics.map((topic, idx) => (
              <button
                key={idx}
                onClick={() => onTopicClick(topic)}
                className="px-2.5 py-1 text-xs font-mono bg-secondary text-secondary-foreground border border-border hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                {topic}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Message Bubble ──────────────────────────────────────────────────────────

function MessageBubble({ message, onTopicClick }: { message: Message; onTopicClick: (topic: string) => void }) {
  const isUser = message.role === 'user'

  if (isUser) {
    return (
      <div className="flex justify-end px-4 py-2">
        <div className="max-w-[75%] bg-primary text-primary-foreground px-4 py-2.5">
          <p className="text-sm font-mono whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <div className="w-7 h-7 flex-shrink-0 flex items-center justify-center bg-primary text-primary-foreground">
        <VscTerminal className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 bg-card border border-border px-4 py-3">
        {message.parsedResponse ? (
          <AgentResponse parsed={message.parsedResponse} onTopicClick={onTopicClick} />
        ) : (
          <MarkdownRenderer text={message.content || ''} />
        )}
      </div>
    </div>
  )
}

// ─── Welcome Card ────────────────────────────────────────────────────────────

function WelcomeCard({ onPromptClick }: { onPromptClick: (prompt: string) => void }) {
  return (
    <div className="flex-1 flex items-center justify-center px-4">
      <div className="max-w-lg w-full">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-primary text-primary-foreground mb-4">
            <VscTerminal className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-semibold font-mono text-foreground mb-2" style={amberGlowStrong}>
            PacketForge
          </h1>
          <p className="text-sm text-muted-foreground font-mono">
            Linux kernel networking assistant for packet interception, fragmentation, and reassembly
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {QUICK_PROMPTS.map((qp, idx) => (
            <button
              key={idx}
              onClick={() => onPromptClick(qp.prompt)}
              className="text-left px-3 py-3 bg-card border border-border hover:bg-secondary hover:border-primary transition-colors group"
            >
              <div className="flex items-start gap-2.5">
                <VscCode className="w-4 h-4 text-muted-foreground group-hover:text-foreground flex-shrink-0 mt-0.5" />
                <span className="text-xs font-mono text-muted-foreground group-hover:text-foreground leading-relaxed">{qp.label}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────

function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  isOpen,
  onClose,
}: {
  conversations: Conversation[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
  isOpen: boolean
  onClose: () => void
}) {
  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={onClose} />
      )}

      <aside
        className={`fixed md:relative z-50 md:z-auto top-0 left-0 h-full w-64 bg-card border-r border-border flex flex-col transition-transform duration-200 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* Sidebar header */}
        <div className="flex items-center justify-between px-3 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <VscTerminal className="w-4 h-4 text-foreground" />
            <span className="text-xs font-mono font-semibold text-foreground tracking-wider uppercase" style={amberGlow}>PacketForge</span>
          </div>
          <button onClick={onClose} className="md:hidden text-muted-foreground hover:text-foreground p-1">
            <FiX className="w-4 h-4" />
          </button>
        </div>

        {/* New chat button */}
        <div className="px-3 py-2">
          <button
            onClick={() => { onNew(); onClose(); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-mono bg-secondary text-secondary-foreground border border-border hover:bg-muted hover:text-foreground transition-colors"
          >
            <VscAdd className="w-3.5 h-3.5" />
            <span className="tracking-wider uppercase">new chat</span>
          </button>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto px-2 py-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-muted-foreground font-mono text-center py-8 px-2">No conversations yet. Start a new chat.</p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between px-2.5 py-2 mb-0.5 cursor-pointer border transition-colors ${activeId === conv.id ? 'bg-secondary border-border text-foreground' : 'border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
                onClick={() => { onSelect(conv.id); onClose(); }}
              >
                <div className="flex-1 min-w-0 mr-2">
                  <p className="text-xs font-mono truncate">{conv.title}</p>
                  <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                    {new Date(conv.updatedAt).toLocaleDateString()} {new Date(conv.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(conv.id); }}
                  className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity p-1"
                  aria-label="Delete conversation"
                >
                  <VscTrash className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Agent info */}
        <div className="px-3 py-3 border-t border-border">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-2 h-2 bg-primary animate-pulse" />
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">agent status</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">Kernel Driver Assistant</p>
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mt-0.5 truncate" title={AGENT_ID}>ID: {AGENT_ID.slice(0, 12)}...</p>
        </div>
      </aside>
    </>
  )
}

// ─── ErrorBoundary ───────────────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2 font-mono">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm font-mono">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground font-mono text-sm">
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function Page() {
  // State
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sampleData, setSampleData] = useState(false)
  const [mounted, setMounted] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Load from localStorage on mount
  useEffect(() => {
    setMounted(true)
    const stored = loadConversations()
    if (stored.length > 0) {
      setConversations(stored)
    }
  }, [])

  // Save to localStorage when conversations change
  useEffect(() => {
    if (mounted) {
      saveConversations(conversations)
    }
  }, [conversations, mounted])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversations, activeConvId, loading])

  // Resize textarea
  const handleTextareaChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value)
    const ta = e.target
    ta.style.height = 'auto'
    const maxHeight = 6 * 24 // ~6 lines
    ta.style.height = Math.min(ta.scrollHeight, maxHeight) + 'px'
  }, [])

  // Get active conversation
  const displayConversations = sampleData && conversations.length === 0
    ? SAMPLE_CONVERSATIONS
    : conversations

  const activeConv = displayConversations.find(c => c.id === activeConvId) || null
  const messages = activeConv?.messages || []

  // Create new conversation
  const handleNewChat = useCallback(() => {
    setActiveConvId(null)
    setInput('')
    setError(null)
  }, [])

  // Select conversation
  const handleSelectConv = useCallback((id: string) => {
    setActiveConvId(id)
    setInput('')
    setError(null)
  }, [])

  // Delete conversation
  const handleDeleteConv = useCallback((id: string) => {
    setConversations(prev => prev.filter(c => c.id !== id))
    if (activeConvId === id) {
      setActiveConvId(null)
    }
  }, [activeConvId])

  // Send message
  const handleSend = useCallback(async (messageText?: string) => {
    const text = (messageText || input).trim()
    if (!text || loading) return

    setInput('')
    setError(null)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    const now = Date.now()
    const userMsg: Message = {
      id: generateId(),
      role: 'user',
      content: text,
      timestamp: now,
    }

    let convId = activeConvId
    let sessionId = activeConv?.sessionId || ''

    if (!convId || !conversations.find(c => c.id === convId)) {
      // Create new conversation
      const newConvId = generateId()
      sessionId = generateId()
      const newConv: Conversation = {
        id: newConvId,
        title: text.length > 50 ? text.slice(0, 50) + '...' : text,
        messages: [userMsg],
        createdAt: now,
        updatedAt: now,
        sessionId,
      }
      convId = newConvId
      setConversations(prev => [newConv, ...prev])
      setActiveConvId(newConvId)
    } else {
      // Add to existing conversation
      sessionId = activeConv?.sessionId || generateId()
      setConversations(prev =>
        prev.map(c =>
          c.id === convId
            ? { ...c, messages: [...c.messages, userMsg], updatedAt: now }
            : c
        )
      )
    }

    // Call agent
    setLoading(true)
    try {
      const result = await callAIAgent(text, AGENT_ID, { session_id: sessionId })

      let assistantMsg: Message

      if (result.success && result?.response?.result) {
        const agentResult = result.response.result
        assistantMsg = {
          id: generateId(),
          role: 'assistant',
          content: agentResult?.content || agentResult?.text || agentResult?.message || '',
          parsedResponse: {
            response_type: agentResult?.response_type || '',
            title: agentResult?.title || '',
            content: agentResult?.content || '',
            kernel_version_notes: agentResult?.kernel_version_notes || '',
            warnings: agentResult?.warnings || '',
            related_topics: agentResult?.related_topics || '',
          },
          timestamp: Date.now(),
        }
      } else {
        const fallbackText = result?.response?.message || result?.error || 'No response received from agent.'
        assistantMsg = {
          id: generateId(),
          role: 'assistant',
          content: fallbackText,
          timestamp: Date.now(),
        }
      }

      const finalConvId = convId
      setConversations(prev =>
        prev.map(c =>
          c.id === finalConvId
            ? { ...c, messages: [...c.messages, assistantMsg], updatedAt: Date.now() }
            : c
        )
      )
    } catch (err) {
      setError('Failed to get response. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [input, loading, activeConvId, activeConv, conversations])

  // Handle topic click
  const handleTopicClick = useCallback((topic: string) => {
    handleSend(topic)
  }, [handleSend])

  // Handle keyboard
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  // Sample data toggle
  const handleSampleToggle = useCallback(() => {
    setSampleData(prev => {
      const newVal = !prev
      if (newVal && conversations.length === 0) {
        // When enabling, set first sample as active
        setActiveConvId('sample-1')
      } else if (!newVal) {
        // When disabling, clear sample selection if it was a sample
        if (activeConvId?.startsWith('sample-')) {
          setActiveConvId(null)
        }
      }
      return newVal
    })
  }, [conversations.length, activeConvId])

  if (!mounted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2">
          <span className="text-sm font-mono text-foreground" style={amberGlow}>initializing</span>
          <span className="inline-block w-2 h-4 bg-foreground animate-pulse" />
        </div>
      </div>
    )
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen h-screen bg-background text-foreground flex overflow-hidden font-mono">
        {/* Sidebar */}
        <Sidebar
          conversations={displayConversations}
          activeId={activeConvId}
          onSelect={handleSelectConv}
          onNew={handleNewChat}
          onDelete={handleDeleteConv}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {/* Main Area */}
        <main className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <header className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-card">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="md:hidden text-muted-foreground hover:text-foreground p-1"
                aria-label="Open sidebar"
              >
                <FiMenu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2">
                <VscTerminal className="w-5 h-5 text-foreground" />
                <h1 className="text-sm font-semibold tracking-wider uppercase text-foreground" style={amberGlow}>
                  PacketForge
                </h1>
              </div>
              <span className="hidden sm:inline text-[10px] text-muted-foreground font-mono tracking-wider">// kernel driver assistant</span>
            </div>

            <div className="flex items-center gap-3">
              {/* Active agent indicator */}
              {loading && (
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-primary animate-pulse" />
                  <span className="text-[10px] text-muted-foreground font-mono tracking-wider uppercase hidden sm:inline">processing</span>
                </div>
              )}

              {/* Sample data toggle */}
              <label className="flex items-center gap-2 cursor-pointer">
                <span className="text-[10px] text-muted-foreground font-mono tracking-wider uppercase">sample data</span>
                <div
                  className={`relative w-8 h-4 border transition-colors ${sampleData ? 'bg-primary border-primary' : 'bg-input border-border'}`}
                  onClick={handleSampleToggle}
                >
                  <div
                    className={`absolute top-0.5 w-3 h-3 transition-transform ${sampleData ? 'translate-x-4 bg-primary-foreground' : 'translate-x-0.5 bg-muted-foreground'}`}
                  />
                </div>
              </label>
            </div>
          </header>

          {/* Chat Area */}
          <div className="flex-1 overflow-y-auto">
            {messages.length === 0 && !loading ? (
              <WelcomeCard onPromptClick={(prompt) => handleSend(prompt)} />
            ) : (
              <div className="py-4">
                {messages.map((msg) => (
                  <MessageBubble key={msg.id} message={msg} onTopicClick={handleTopicClick} />
                ))}
                {loading && <TypingIndicator />}
                {error && (
                  <div className="px-4 py-2">
                    <div className="flex items-center gap-2 p-3 border border-border" style={{ backgroundColor: 'hsla(0, 100%, 50%, 0.06)', borderColor: 'hsla(0, 100%, 50%, 0.3)' }}>
                      <VscWarning className="w-4 h-4 flex-shrink-0" style={{ color: 'hsl(0, 100%, 60%)' }} />
                      <span className="text-sm font-mono" style={{ color: 'hsl(0, 80%, 70%)' }}>{error}</span>
                      <button
                        onClick={() => setError(null)}
                        className="ml-auto text-xs font-mono px-2 py-1 bg-secondary text-secondary-foreground border border-border hover:bg-muted transition-colors"
                      >
                        dismiss
                      </button>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="border-t border-border bg-card px-4 py-3">
            <div className="flex items-end gap-2 max-w-4xl mx-auto">
              <div className="flex-1 border border-border bg-input focus-within:border-primary transition-colors">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={handleTextareaChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about packet handling, paste code to debug..."
                  rows={1}
                  disabled={loading}
                  className="w-full bg-transparent text-foreground text-sm font-mono px-3 py-2.5 resize-none outline-none placeholder:text-muted-foreground disabled:opacity-50"
                  style={{ maxHeight: '144px' }}
                />
              </div>
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || loading}
                className="flex items-center justify-center w-10 h-10 bg-primary text-primary-foreground hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0"
                aria-label="Send message"
              >
                {loading ? (
                  <FiLoader className="w-4 h-4 animate-spin" />
                ) : (
                  <VscSend className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground font-mono mt-1.5 text-center tracking-wider">
              Enter to send / Shift+Enter for new line
            </p>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
