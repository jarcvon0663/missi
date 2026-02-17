// src/pages/index.js
import { useEffect, useState, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Head from "next/head";

// Información del proveedor inyectada
const PROVIDER_INFO = {
  name: "Cerebras",
  url: "https://cerebras.ai",
  models: [
  { id: "llama3.1-8b", label: "Llama 3.1 8B (Fast)" },
  { id: "llama3.1-70b", label: "Llama 3.1 70B (Powerful)" },
  { id: "gpt-oss-120b", label: "GPT-OSS 120B (Potente)" }
  ]
};

export default function Home() {
  // Estado para gestión de chats y mensajes
  const [chats, setChats] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState([]); // Mensajes del chat actual
  
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [model, setModel] = useState(PROVIDER_INFO.models[0].id);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const chatEndRef = useRef(null);

  // Cargar historial al iniciar
  useEffect(() => {
    try {
      const saved = localStorage.getItem("jarc:history");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setChats(parsed);
          // Cargar el mas reciente por defecto
          const last = parsed[0];
          setCurrentChatId(last.id);
          setMessages(last.messages || []);
        } else {
          // Si no hay historial válido, iniciar nuevo
          startNewChat();
        }
      } else {
        startNewChat();
      }
    } catch (e) {
      console.error("Error loading history:", e);
      startNewChat();
    }
  }, []);

  // Guardar historial cuando cambian los chats
  useEffect(() => {
    if (chats.length > 0) {
      localStorage.setItem("jarc:history", JSON.stringify(chats));
    }
  }, [chats]);

  // Actualizar mensajes cuando cambia el chat actual
  useEffect(() => {
    if (!currentChatId) return;
    const chat = chats.find(c => c.id === currentChatId);
    if (chat) {
      setMessages(chat.messages || []);
    }
  }, [currentChatId, chats]);

  // Auto-scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const startNewChat = () => {
    const newId = Date.now().toString();
    const newChat = {
      id: newId,
      title: "Nuevo Chat",
      messages: [],
      createdAt: Date.now()
    };
    
    setChats(prev => [newChat, ...prev]);
    setCurrentChatId(newId);
    setMessages([]);
    setInput("");
    setIsSidebarOpen(false); // Cerrar sidebar en mobile al crear nuevo
  };

  const deleteChat = (e, id) => {
    e.stopPropagation();
    const newChats = chats.filter(c => c.id !== id);
    setChats(newChats);
    if (newChats.length === 0) {
      startNewChat();
    } else if (currentChatId === id) {
      setCurrentChatId(newChats[0].id);
    }
    localStorage.setItem("jarc:history", JSON.stringify(newChats));
  };

  const updateCurrentChat = (newMessages) => {
    setMessages(newMessages);
    
    setChats(prev => prev.map(c => {
      if (c.id === currentChatId) {
        // Actualizar título si es el primer mensaje del usuario
        let title = c.title;
        if (c.messages.length === 0 && newMessages.length > 0) {
          const firstMsg = newMessages.find(m => m.role === "user");
          if (firstMsg) {
            title = firstMsg.content.slice(0, 30) + (firstMsg.content.length > 30 ? "..." : "");
          }
        }
        return { ...c, messages: newMessages, title };
      }
      return c;
    }));
  };

  const send = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = { role: "user", content: input };
    const newHistory = [...messages, userMsg];
    
    // Actualizar estado local y persistencia
    updateCurrentChat(newHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input, model }),
      });

      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || res.statusText);
      }

      const assistantMsg = { role: "assistant", content: data.reply };
      updateCurrentChat([...newHistory, assistantMsg]);
    } catch (err) {
      console.error(err);
      const errorMsg = { 
        role: "assistant", 
        content: "Error: " + (err.message || "No se pudo conectar con la IA.") 
      };
      updateCurrentChat([...newHistory, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">
      <Head>
        <title>JARC AI - Cerebras</title>
      </Head>

      {/* Sidebar Mobile Toggle */}
      <button 
        className="mobile-menu-btn"
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
      >
        ☰
      </button>

      {/* Sidebar */}
      <div className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <button onClick={startNewChat} className="new-chat-btn">
            + Nuevo Chat
          </button>
        </div>
        <div className="chat-list">
          {chats.map(chat => (
            <div 
              key={chat.id} 
              className={`chat-item ${chat.id === currentChatId ? "active" : ""}`}
              onClick={() => {
                setCurrentChatId(chat.id);
                setIsSidebarOpen(false);
              }}
            >
              <span>{chat.title}</span>
              <button 
                className="delete-btn"
                onClick={(e) => deleteChat(e, chat.id)}
                title="Borrar chat"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="chat-area">
        <div className="chat-container">
          <div className="chat-header">
            <h1>🤖 {projectName} IA</h1>
            <p className="subtitle">
              Powered by <a href={PROVIDER_INFO.url} target="_blank" rel="noreferrer">{PROVIDER_INFO.name}</a>
            </p>
            
            <div style={{ marginTop: 10 }} className="model-selector">
              <label style={{ fontSize: "0.9rem", color: "#666" }}>🧠 Modelo:</label>
              <select 
                value={model} 
                onChange={(e) => setModel(e.target.value)}
              >
                {PROVIDER_INFO.models.map(m => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="chat-box">
            {messages.length === 0 && (
              <div style={{ textAlign: "center", color: "#888", marginTop: "40px" }}>
                <p>¡Hola! ¿En qué puedo ayudarte hoy?</p>
              </div>
            )}
            
            {messages.map((msg, i) => (
              <div key={i} className={`message-row ${msg.role === "user" ? "user" : "assistant"}`}>
                <div className={`message ${msg.role === "user" ? "user-msg" : "assistant-msg"}`}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {msg.content}
                  </ReactMarkdown>
                </div>
              </div>
            ))}
            
            {loading && (
              <div className="message-row assistant">
                <div className="message assistant-msg loading">
                  <span>Pensando</span>
                  <div className="typing-indicator">
                    <span></span><span></span><span></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={send} className="chat-form">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={loading ? "Esperando respuesta..." : "Escribe tu mensaje…"}
              disabled={loading}
            />
            <button type="submit" disabled={loading || !input.trim()}>
              {loading ? "⏳" : "🚀"}
            </button>
          </form>
          <div className="footer">
            <span>Creado con ❤️ por <strong>JARC-AI</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
}
