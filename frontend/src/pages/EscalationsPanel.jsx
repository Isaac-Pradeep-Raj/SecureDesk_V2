import { useState, useEffect, useRef } from "react";

function EscalationsPanel() {
  const [escalations, setEscalations] = useState([]);
  const [replyText, setReplyText] = useState("");
  const [activeEsc, setActiveEsc] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const currentRole = localStorage.getItem("role");

  const scrollRef = useRef(null);
  const fileInputRef = useRef(null);

  const fetchEsc = async () => {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch("http://localhost:5000/api/escalations", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setEscalations(await res.json());
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    fetchEsc();
    const intervalId = setInterval(() => {
      fetchEsc();
    }, 3000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (activeEsc) {
      const updatedMatch = escalations.find(e => e.id === activeEsc.id);
      if (updatedMatch) setActiveEsc(updatedMatch);
    }
  }, [escalations]);

  useEffect(() => {
    if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeEsc]);

  const handleRespond = async (resolve = false) => {
    if ((!resolve && !replyText.trim() && !selectedFile) || !activeEsc) return;
    const token = localStorage.getItem("token");

    let fileUrl = null;
    let fileName = null;

    if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        try {
            const uploadRes = await fetch("http://localhost:5000/api/escalations/upload", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: formData
            });
            if (uploadRes.ok) {
                const uploadData = await uploadRes.json();
                fileUrl = uploadData.file_url;
                fileName = uploadData.file_name;
            } else {
                alert("Failed to upload file");
                return;
            }
        } catch (err) {
            alert("Failed to upload file");
            return;
        }
    }

    try {
      await fetch("http://localhost:5000/api/escalations/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          escalation_id: activeEsc.id,
          response_text: replyText,
          file_url: fileUrl,
          file_name: fileName,
          resolve: resolve
        })
      });
      setReplyText("");
      setSelectedFile(null);
      fetchEsc(); // Will trigger activeEsc update via useEffect
    } catch (err) { alert("Failed to respond"); }
  };

  return (
    <div className="p-6 bg-white rounded shadow mx-4 my-2 flex-1 flex flex-col md:flex-row gap-4 h-full overflow-hidden">
      <div className="w-full md:w-1/3 border-r pr-4 overflow-y-auto">
        <h2 className="text-xl font-bold mb-4">Escalations</h2>
        {escalations.length === 0 && <p className="text-gray-500 text-sm">No escalations pending.</p>}
        {escalations.map(esc => (
          <div
            key={esc.id}
            onClick={() => setActiveEsc(esc)}
            className={`p-3 border rounded mb-2 cursor-pointer ${activeEsc?.id === esc.id ? "bg-blue-50 border-blue-400" : "hover:bg-gray-50"} ${esc.status === 'RESOLVED' ? "opacity-50" : ""}`}
          >
            <div className="flex justify-between items-start mb-1">
              <span className="text-xs font-semibold bg-gray-200 px-2 py-0.5 rounded">{esc.user_role}</span>
              <span className="text-[10px] text-gray-500">{new Date(esc.created_at).toLocaleDateString()}</span>
            </div>
            <p className="text-sm text-gray-800 line-clamp-2">{esc.query_text}</p>
            {esc.status === 'RESOLVED' && <span className="text-xs text-green-600 font-semibold">Resolved</span>}
            {esc.status === 'OPEN' && <span className="text-xs text-red-600 font-semibold">Open</span>}
          </div>
        ))}
      </div>
      <div className="w-full md:w-2/3 flex flex-col pl-4">
        {activeEsc ? (
          <>
            <h3 className="text-lg font-semibold border-b pb-2 mb-4 flex justify-between items-center">
              <span>Ticket #{activeEsc.id}</span>
              {activeEsc.status === "RESOLVED" && (
                  <span className="text-sm text-green-600 font-medium">RESOLVED</span>
              )}
            </h3>
            
            <div ref={scrollRef} className="flex-1 overflow-y-auto mb-4 bg-gray-50 p-4 rounded border">
              <div className="mb-4">
                <span className="text-xs text-gray-500">[{activeEsc.user_role}] (Original Query):</span>
                <div className="bg-white p-3 rounded shadow-sm border mt-1 select-text">
                  {activeEsc.query_text}
                </div>
              </div>

              {activeEsc.response_text && (() => {
                try {
                  const history = JSON.parse(activeEsc.response_text);
                  return history.map((msg, idx) => {
                    const isMe = msg.sender === currentRole;
                    return (
                      <div key={idx} className={`mb-4 flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                        <span className="text-xs text-gray-500">{isMe ? "You" : msg.sender}:</span>
                        <div className={`p-3 rounded shadow-sm border mt-1 max-w-[80%] ${isMe ? "bg-blue-100 text-blue-900" : "bg-white"}`}>
                          {msg.text && <div className="break-words select-text">{msg.text}</div>}
                          {msg.file_url && (
                             <div className="mt-2">
                               {msg.file_url.match(/\.(jpeg|jpg|gif|png|webp)$/i) ? (
                                   <img src={msg.file_url} alt="attachment" className="max-h-64 object-contain rounded border cursor-pointer hover:opacity-90 bg-white" onClick={() => window.open(msg.file_url, "_blank")} />
                               ) : (
                                   <a href={msg.file_url} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline flex items-center gap-1 font-medium text-sm">
                                       <span>📄</span> {msg.file_name || "Download Attachment"}
                                   </a>
                               )}
                             </div>
                          )}
                        </div>
                      </div>
                    );
                  });
                } catch (err) {
                  const isMe = "Support" === currentRole;
                  return (
                    <div className={`mb-4 flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                      <span className="text-xs text-gray-500">Support Response:</span>
                      <div className={`p-3 rounded shadow-sm border mt-1 max-w-[80%] select-text ${isMe ? "bg-blue-100 text-blue-900" : "bg-white"}`}>
                        {activeEsc.response_text}
                      </div>
                    </div>
                  );
                }
              })()}
            </div>

            {activeEsc.status === "OPEN" && (
              <div className="flex flex-col gap-2">
                {selectedFile && (
                  <div className="flex items-center gap-2 bg-blue-50 text-blue-800 px-3 py-2 rounded text-sm border border-blue-200">
                    <span>📎 {selectedFile.name}</span>
                    <button onClick={() => setSelectedFile(null)} className="text-red-500 font-bold ml-auto hover:text-red-700">✕</button>
                  </div>
                )}
                <div className="flex gap-2 items-start">
                  <textarea
                    className="border rounded p-2 text-sm flex-1 h-20 resize-none"
                    placeholder="Type your response..."
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                  />
                  <div className="flex flex-col gap-2 h-20">
                    <input
                      type="file"
                      ref={fileInputRef}
                      className="hidden"
                      onChange={e => {
                        if (e.target.files[0]) setSelectedFile(e.target.files[0]);
                        // Reset the input so the same file could be selected again if needed
                        e.target.value = null;
                      }}
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-gray-100 border hover:bg-gray-200 text-gray-700 font-medium py-1 px-3 rounded flex-1 flex items-center justify-center transition-colors"
                      title="Attach File"
                    >
                      📎
                    </button>
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-1">
                  <button
                    onClick={() => handleRespond(false)}
                    className="bg-gray-600 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded transition-colors"
                  >
                    Send Reply
                  </button>
                  <button
                    onClick={() => handleRespond(true)}
                    className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded transition-colors"
                  >
                    Reply & Resolve
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400">
            Select an escalation to view details and respond.
          </div>
        )}
      </div>
    </div>
  );
}
export default EscalationsPanel;
