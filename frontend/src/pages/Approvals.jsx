import { useState, useEffect } from "react";

function Approvals() {
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchRequests = async () => {
        setLoading(true);
        setError(null);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("http://localhost:5000/api/access/requests", {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            if (!res.ok) throw new Error("Failed to fetch requests");
            const data = await res.json();
            setRequests(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, []);

    const handleApprove = async (id) => {
        const durationStr = window.prompt("Enter access duration in minutes (default is 1 minute):", "1");
        if (durationStr === null) {
            // User cancelled the prompt
            return;
        }
        const duration = parseInt(durationStr, 10);
        if (isNaN(duration) || duration <= 0) {
            alert("Invalid duration. Please enter a valid number of minutes.");
            return;
        }

        try {
            const token = localStorage.getItem("token");
            const res = await fetch("http://localhost:5000/api/access/approve", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ request_id: id, duration })
            });
            if (res.ok) {
                alert(`Request approved for ${duration} minute(s).`);
                fetchRequests(); // Refresh the list
            } else {
                const data = await res.json();
                alert(data.msg || "Failed to approve");
            }
        } catch (err) {
            alert("Error approving request: " + err.message);
        }
    };

    const handleReject = async (id) => {
        const confirmReject = window.confirm("Are you sure you want to ignore this request?");
        if (!confirmReject) return;

        try {
            const token = localStorage.getItem("token");
            const res = await fetch("http://localhost:5000/api/access/reject", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ request_id: id })
            });
            if (res.ok) {
                alert("Request ignored.");
                fetchRequests(); // Refresh the list
            } else {
                const data = await res.json();
                alert(data.msg || "Failed to ignore request.");
            }
        } catch (err) {
            alert("Error ignoring request: " + err.message);
        }
    };

    if (loading) return <div className="p-4">Loading requests...</div>;
    if (error) return <div className="p-4 text-red-500">Error: {error}</div>;

    return (
        <div className="p-6 bg-white rounded shadow min-h-full">
            <h2 className="text-2xl font-bold mb-4">Pending Access Requests</h2>
            {requests.length === 0 ? (
                <p className="text-gray-500">No pending requests at this time.</p>
            ) : (
                <div className="space-y-4">
                    {requests.map(req => (
                        <div key={req.id} className="border p-4 rounded bg-gray-50 flex justify-between items-center">
                            <div>
                                <p className="text-lg font-semibold text-gray-800">Department: <span className="text-blue-600">{req.requester_role}</span></p>
                                <p className="text-sm text-gray-600">Asking for: {req.classification} access to {req.target_domain}</p>
                                {req.query_text && (
                                    <div className="mt-2 p-2 bg-yellow-50 border border-yellow-200 rounded">
                                        <p className="text-xs font-semibold text-yellow-800">Requested Information Context:</p>
                                        <p className="text-sm italic text-gray-700">"{req.query_text}"</p>
                                    </div>
                                )}
                                <p className="text-xs text-gray-400 mt-2">Requested at: {req.created_at}</p>
                            </div>
                            <div className="flex flex-col gap-2">
                                <button
                                    onClick={() => handleApprove(req.id)}
                                    className="bg-green-600 hover:bg-green-700 text-white font-semibold py-2 px-4 rounded transition-colors"
                                >
                                    Grant Permission
                                </button>
                                <button
                                    onClick={() => handleReject(req.id)}
                                    className="bg-gray-400 hover:bg-gray-500 text-white font-semibold py-1 px-4 rounded transition-colors text-sm border hover:border-transparent opacity-80"
                                >
                                    Ignore
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default Approvals;
