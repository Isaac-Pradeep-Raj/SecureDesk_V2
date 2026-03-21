import { useState, useEffect } from "react";

function Topbar({
  role,
  department,
  onLogout,
  page,
  setPage,
  isAdmin,
}) {
  const [notifications, setNotifications] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token || !role) return;

    fetch("http://localhost:5000/api/notifications", {
      headers: { Authorization: `Bearer ${token}` }
    })
    .then(r => r.json())
    .then(data => {
      if(Array.isArray(data)) {
        setNotifications(prev => {
           // Merge data from GET with any SSE notifications that might have beaten it 
           const merged = [...prev];
           data.forEach(d => {
              if(!merged.find(m => m.id === d.id)) merged.push(d);
           });
           // Sort descending by created_at or id
           return merged.sort((a,b) => b.id - a.id);
        });
      }
    })
    .catch(console.error);

    const source = new EventSource(`http://localhost:5000/api/notifications/stream?role=${role}`);
    
    source.onmessage = (event) => {
      const newNotif = JSON.parse(event.data);
      setNotifications(prev => {
        if (prev.find(n => n.id === newNotif.id)) return prev;
        return [newNotif, ...prev];
      });
      
      if (newNotif.type === "ACCESS_GRANTED") {
        window.dispatchEvent(new CustomEvent('AccessGranted', { detail: newNotif }));
      }
    };

    return () => source.close();
  }, [role]);

  const markRead = async (id) => {
    const token = localStorage.getItem("token");
    await fetch(`http://localhost:5000/api/notifications/${id}/read`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    setNotifications(prev => prev.map(n => n.id === id ? {...n, is_read: 1} : n));
  };

  const unreadCount = notifications.filter(n => n.is_read === 0).length;
  return (
    <div className="h-14 bg-white shadow flex items-center justify-between px-6">
      <div>
        <h2 className="font-semibold text-gray-700">
          SecureDesk Assistant
        </h2>

        <p className="text-xs text-gray-500">
          Active Domain: {department || "General"}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => setPage("chat")}
          className={`px-3 py-1 rounded ${
            page === "chat"
              ? "bg-blue-600 text-white"
              : "bg-gray-200 text-gray-700"
          }`}
        >
          Chat
        </button>

        {isAdmin && (
          <button
            onClick={() => setPage("upload")}
            className={`px-3 py-1 rounded ${
              page === "upload"
                ? "bg-blue-600 text-white"
                : "bg-gray-200 text-gray-700"
            }`}
          >
            Upload
          </button>
        )}

        <div className="relative">
          <button 
            onClick={() => setShowDropdown(!showDropdown)}
            className="p-1 rounded hover:bg-gray-100 flex items-center relative"
          >
            <span className="text-xl">🔔</span>
            {unreadCount > 0 && (
              <span className="absolute top-0 right-0 bg-red-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {showDropdown && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded shadow-lg border z-50 max-h-96 overflow-y-auto">
              <div className="p-2 border-b font-semibold bg-gray-50">Notifications</div>
              {notifications.length === 0 ? (
                <div className="p-4 text-sm text-gray-500 text-center">No notifications</div>
              ) : (
                notifications.map(n => (
                  <div 
                    key={n.id} 
                    className={`p-3 border-b text-sm cursor-pointer hover:bg-gray-50 transition-colors ${n.is_read ? 'text-gray-600' : 'text-black font-medium bg-blue-50/50'}`}
                    onClick={() => {
                      if (!n.is_read) markRead(n.id);
                    }}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-xs font-semibold text-blue-600">{n.type.replace('_', ' ')}</span>
                      <span className="text-[10px] text-gray-400">{new Date(n.created_at).toLocaleTimeString()}</span>
                    </div>
                    <p>{n.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <span className="text-sm text-gray-600">
          Role: {role}
        </span>

        <button
          onClick={onLogout}
          className="bg-red-500 text-white px-3 py-1 rounded"
        >
          Logout
        </button>
      </div>
    </div>
  );
}

export default Topbar;
