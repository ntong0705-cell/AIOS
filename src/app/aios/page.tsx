'use client';

/**
 * AIOS Terminal Page
 *
 * A minimal terminal interface for interacting with the AIOS kernel.
 * Features:
 * - Input field for user messages
 * - ANSI output display area
 * - Session management (create/reuse)
 * - Streaming response display
 *
 * @example
 * Visit /aios in the browser to use the terminal interface.
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';

// ==========================================
// Types
// ==========================================

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

interface SessionInfo {
  id: string;
  created: boolean;
}

// ==========================================
// Components
// ==========================================

/**
 * ANSI-aware text display component.
 * Renders ANSI escape sequences as styled HTML.
 */
function AnsiDisplay({ content }: { content: string }): React.ReactElement {
  // Simple ANSI to HTML conversion for basic colors
  const ansiToHtml = (text: string): string => {
    // Escape HTML special characters
    let html = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Convert ANSI color codes to HTML spans
    // This is a simplified conversion - handles basic colors
    const colorMap: Record<string, string> = {
      '30': 'color: #000000', // Black
      '31': 'color: #ff0000', // Red
      '32': 'color: #33ff00', // Green
      '33': 'color: #ffff00', // Yellow
      '34': 'color: #0000ff', // Blue
      '35': 'color: #ff00ff', // Magenta
      '36': 'color: #00ffff', // Cyan
      '37': 'color: #ffffff', // White
      '90': 'color: #808080', // Bright Black (Gray)
      '91': 'color: #ff5555', // Bright Red
      '92': 'color: #55ff55', // Bright Green
      '93': 'color: #ffff55', // Bright Yellow
      '94': 'color: #5555ff', // Bright Blue
      '95': 'color: #ff55ff', // Bright Magenta
      '96': 'color: #55ffff', // Bright Cyan
      '97': 'color: #ffffff', // Bright White
    };

    // Replace ANSI codes with spans
    html = html.replace(
      /\u001b\[(\d+)m/g,
      (match, code) => {
        if (code === '0') return '</span>';
        if (colorMap[code]) {
          return `<span style="${colorMap[code]}">`;
        }
        return '';
      }
    );

    // Handle bold
    html = html.replace(/\u001b\[1m/g, '<span style="font-weight: bold">');
    html = html.replace(/\u001b\[22m/g, '</span>');

    // Strip remaining ANSI sequences (cursor positioning, etc.)
    html = html.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');

    // Close any unclosed spans
    const openSpans = (html.match(/<span/g) || []).length;
    const closeSpans = (html.match(/<\/span>/g) || []).length;
    for (let i = 0; i < openSpans - closeSpans; i++) {
      html += '</span>';
    }

    // Convert newlines to <br>
    html = html.replace(/\n/g, '<br>');

    return html;
  };

  const htmlContent = ansiToHtml(content);

  return (
    <pre
      className="font-mono text-sm whitespace-pre-wrap break-all"
      style={{ fontFamily: 'Maple Mono NF CN, monospace' }}
      dangerouslySetInnerHTML={{ __html: htmlContent }}
    />
  );
}

/**
 * Terminal input component.
 */
function TerminalInput({
  value,
  onChange,
  onSubmit,
  disabled,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  placeholder?: string;
}): React.ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !disabled) {
      onSubmit();
    }
  };

  // Auto-focus on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="flex items-center gap-2">
      <span className="text-green-400 font-mono">{'>'}</span>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        className="flex-1 bg-transparent border-none outline-none text-green-400 font-mono placeholder:text-gray-600"
        style={{ fontFamily: 'Maple Mono NF CN, monospace' }}
        aria-label="Terminal input"
      />
    </div>
  );
}

/**
 * Session info display component.
 */
function SessionBadge({ session }: { session: SessionInfo | null }): React.ReactElement {
  if (!session) {
    return (
      <span className="text-xs text-gray-600 font-mono">
        No active session
      </span>
    );
  }

  return (
    <span className="text-xs text-gray-500 font-mono">
      Session: {session.id.slice(0, 16)}...
      {session.created && <span className="text-green-500 ml-2">(new)</span>}
    </span>
  );
}

// ==========================================
// Main Page Component
// ==========================================

export default function AIOSPage(): React.ReactElement {
  // State
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [currentOutput, setCurrentOutput] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Refs
  const outputRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Auto-scroll output
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [currentOutput, messages]);

  /**
   * Handle form submission.
   */
  const handleSubmit = useCallback(async () => {
    const message = inputValue.trim();
    if (!message || isLoading) return;

    // Clear any previous error
    setError(null);

    // Add user message
    const userMessage: Message = {
      id: `msg_${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);
    setCurrentOutput('');

    const TIMEOUT_MS = 30000;

    try {
      // Abort any existing request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      // Set up timeout
      const timeoutId = setTimeout(() => {
        abortControllerRef.current?.abort();
      }, TIMEOUT_MS);

      // Send request to API
      const response = await fetch('/api/aios/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session?.id,
          message,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      // Handle streaming response
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }

      // Get session ID from response header
      const newSessionId = response.headers.get('X-Session-ID');
      if (newSessionId && (!session || session.id !== newSessionId)) {
        setSession({
          id: newSessionId,
          created: !session,
        });
      }

      const chunks: string[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // Decode chunk and add to buffer
        chunks.push(new TextDecoder().decode(value));
        const fullOutput = chunks.join('');
        setCurrentOutput(fullOutput);
      }

      const fullOutput = chunks.join('');

      // Clear timeout on success
      clearTimeout(timeoutId);

      // Add assistant message
      const assistantMessage: Message = {
        id: `msg_${Date.now()}`,
        role: 'assistant',
        content: fullOutput,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setCurrentOutput('');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }

      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      console.error('AIOS Error:', err);
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  }, [inputValue, isLoading, session]);

  /**
   * Clear the conversation and start fresh.
   */
  const handleClear = useCallback(() => {
    setMessages([]);
    setSession(null);
    setCurrentOutput('');
    setError(null);
    setInputValue('');
  }, []);

  return (
    <div className="min-h-screen bg-black text-green-400 p-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <header className="mb-4 border-b border-green-800 pb-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-mono font-bold text-green-400">
              AIOS Terminal
            </h1>
            <div className="flex items-center gap-4">
              <SessionBadge session={session} />
              <button
                onClick={handleClear}
                className="text-xs px-2 py-1 border border-green-800 hover:bg-green-900/30 text-green-400 font-mono transition-colors"
                aria-label="Clear conversation"
              >
                [CLEAR]
              </button>
            </div>
          </div>
        </header>

        {/* Output Area */}
        <div
          ref={outputRef}
          className="mb-4 border border-green-800 bg-black/50 p-4 h-[60vh] overflow-y-auto font-mono text-sm"
          style={{ fontFamily: 'Maple Mono NF CN, monospace' }}
          aria-label="Terminal output"
        >
          {/* Message History */}
          {messages.map((msg) => (
            <div key={msg.id} className="mb-4">
              {msg.role === 'user' ? (
                <div className="flex items-start gap-2">
                  <span className="text-yellow-400 font-mono">{'>'}</span>
                  <span className="text-yellow-400">{msg.content}</span>
                </div>
              ) : (
                <div className="mt-2">
                  <AnsiDisplay content={msg.content} />
                </div>
              )}
            </div>
          ))}

          {/* Current Streaming Output */}
          {currentOutput && (
            <div className="mt-2">
              <AnsiDisplay content={currentOutput} />
            </div>
          )}

          {/* Loading Indicator */}
          {isLoading && !currentOutput && (
            <div className="flex items-center gap-2 text-yellow-400">
              <span className="animate-pulse">Thinking...</span>
            </div>
          )}

          {/* Empty State */}
          {messages.length === 0 && !isLoading && (
            <div className="text-gray-600 italic">
              Type a message to begin...
            </div>
          )}
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-4 p-3 border border-red-800 bg-red-900/20 text-red-400 font-mono text-sm">
            Error: {error}
          </div>
        )}

        {/* Input Area */}
        <div className="border border-green-800 bg-black/50 p-3">
          <TerminalInput
            value={inputValue}
            onChange={setInputValue}
            onSubmit={handleSubmit}
            disabled={isLoading}
            placeholder={isLoading ? 'Processing...' : 'Enter command...'}
          />
        </div>

        {/* Footer */}
        <footer className="mt-4 text-xs text-gray-600 font-mono">
          <div className="flex items-center justify-between">
            <span>AIOS v1.0 | Kernel-Renderer Bridge</span>
            <span>
              {isLoading ? 'Processing...' : 'Ready'}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
