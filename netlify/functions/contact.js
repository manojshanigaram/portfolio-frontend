const { MongoClient } = require("mongodb");
let connection;
function reply(statusCode, message) {
    return { statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify({ success: statusCode === 200, message }) };
}
async function database() {
    if (!connection) {
        const client = new MongoClient(process.env.MONGO_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
        connection = client.connect().catch(async error => { connection = undefined; await client.close().catch(() => {}); throw error; });
    }
    return (await connection).db(process.env.DB_NAME || undefined);
}
exports.handler = async event => {
    if (event.httpMethod !== "POST") return reply(405, "Method not allowed");
    if (!event.body || event.body.length > 24000) return reply(400, "Invalid request");
    let data;
    try { data = JSON.parse(event.body); } catch { return reply(400, "Invalid request"); }
    if (!data || typeof data !== "object") return reply(400, "Invalid request");
    if (data.website) return reply(200, "Message sent successfully!");
    const { name, email, message } = data;
    if ([name,email,message].some(v => typeof v !== "string" || !v.trim()) || name.length > 100 || email.length > 254 || message.length > 3000 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return reply(400, "Please check your contact details and message length.");
    try {
        const contacts = (await database()).collection("contacts");
        const contact = { name: name.trim(), email: email.trim(), message: message.trim(), createdAt: new Date(), notificationStatus: "pending" };
        const saved = await contacts.insertOne(contact);
        let notificationStatus = "failed";
        try {
            if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) throw new Error("Missing Telegram configuration");
            const text = ["New portfolio enquiry", "", "Name: " + contact.name, "Email: " + contact.email, "", contact.message, "", contact.createdAt.toISOString()].join("\n");
            const result = await fetch("https://api.telegram.org/bot" + process.env.TELEGRAM_BOT_TOKEN + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text, link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(4000) });
            if (result.ok && (await result.json()).ok) notificationStatus = "sent";
        } catch { console.error("Telegram notification failed"); }
        await contacts.updateOne({ _id: saved.insertedId }, { $set: { notificationStatus } }).catch(() => console.error("Notification status update failed"));
        return reply(200, "Message sent successfully!");
    } catch { console.error("Contact storage failed"); return reply(500, "Unable to send message. Please try again."); }
};
