import { useState, useEffect } from "react";

function AdminDocumentPanel() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDocs = async () => {
    setLoading(true);
    const token = localStorage.getItem("token");
    try {
      const res = await fetch("http://localhost:5000/api/docs/all", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDocuments(data);
      }
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  const handleAction = async (action, docId, extra = {}) => {
    const token = localStorage.getItem("token");
    let url = "";
    let method = "POST";
    let body = null;

    if (action === "delete") {
      url = `http://localhost:5000/api/docs/${docId}`;
      method = "DELETE";
    } else if (action === "reindex") {
      url = `http://localhost:5000/api/docs/reindex/${docId}`;
    } else if (action === "update") {
      url = `http://localhost:5000/api/docs/update`;
      body = JSON.stringify({ document_id: docId, status: extra.status });
    }

    try {
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body
      });
      const data = await res.json();
      alert(data.msg || "Action completed");
      fetchDocs();
    } catch (err) {
      alert("Error executing action");
    }
  };

  if (loading) return <div className="p-6">Loading documents...</div>;

  return (
    <div className="p-6 bg-white rounded shadow mx-4 my-2 flex-1 overflow-auto">
      <h2 className="text-2xl font-bold mb-4">Document Management</h2>
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-gray-100">
            <th className="p-2 border-b">Document Name</th>
            <th className="p-2 border-b">Department</th>
            <th className="p-2 border-b">Classification</th>
            <th className="p-2 border-b">Uploaded At</th>
            <th className="p-2 border-b">Expiry / Status</th>
            <th className="p-2 border-b">Actions</th>
          </tr>
        </thead>
        <tbody>
          {documents.map(doc => (
            <tr key={doc.id} className="hover:bg-gray-50 border-b">
              <td className="p-2">{doc.filename}</td>
              <td className="p-2">{doc.domain}</td>
              <td className="p-2">
                <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs">
                  {doc.classification}
                </span>
              </td>
              <td className="p-2 text-sm">{new Date(doc.created_at).toLocaleDateString()}</td>
              <td className="p-2 text-sm">
                <span className={`px-2 py-1 rounded text-xs ${doc.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {doc.status}
                </span>
                <br/>
                {doc.expires_at ? <span className="text-gray-500 text-xs">Exp: {new Date(doc.expires_at).toLocaleString()}</span> : <span className="text-gray-500 text-xs">Permanent</span>}
              </td>
              <td className="p-2 space-x-2">
                <button 
                  onClick={() => handleAction("update", doc.id, { status: doc.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })}
                  className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-2 py-1 rounded text-xs"
                >
                  {doc.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                </button>
                <button 
                  onClick={() => handleAction("reindex", doc.id)}
                  className="bg-blue-100 hover:bg-blue-200 text-blue-800 px-2 py-1 rounded text-xs"
                >
                  Re-index
                </button>
                <button 
                  onClick={() => handleAction("delete", doc.id)}
                  className="bg-red-100 hover:bg-red-200 text-red-800 px-2 py-1 rounded text-xs"
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default AdminDocumentPanel;
