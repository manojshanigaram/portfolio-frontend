const { MongoClient } = require("mongodb");
let connection;
const { randomUUID, createHash } = require("node:crypto");
function diagnostic(stage, error, requestId) {
    const names = ["MongoParseError", "MongoServerError", "MongoServerSelectionError", "MongoNetworkError", "MongoNetworkTimeoutError", "MongoInvalidArgumentError", "MongoAuthenticationError", "MongoNotConnectedError", "MongoWriteConcernError", "TypeError", "TimeoutError", "AbortError"];
    const codes = ["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT", "EAI_AGAIN", "ECONNRESET", "ERR_TLS_CERT_ALTNAME_INVALID", "MISSING_MONGO_URI", "MISSING_TELEGRAM_CONFIG"];
    const safeCode = value => Number.isSafeInteger(value) || codes.includes(value) ? value : undefined;
    console.error(JSON.stringify({ event: "contact_failure", requestId, stage,
        errorType: names.includes(error?.name) ? error.name : "OtherError",
        code: safeCode(error?.code), causeCode: safeCode(error?.cause?.code),
        mongoUriConfigured: Boolean(process.env.MONGO_URI?.trim()),
        dbNameConfigured: Boolean(process.env.DB_NAME?.trim()),
        telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
    }));
}
function reply(statusCode, message, extraHeaders = {}) {
    return { statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extraHeaders }, body: JSON.stringify({ success: statusCode === 200, message }) };
}
async function database() {
    if (!connection) {
        if (!process.env.MONGO_URI?.trim()) throw Object.assign(new Error("Missing configuration"), { code: "MISSING_MONGO_URI" });
        const client = new MongoClient(process.env.MONGO_URI.trim(), { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
        connection = client.connect().catch(async error => { connection = undefined; await client.close().catch(() => {}); throw error; });
    }
    return (await connection).db(process.env.DB_NAME || undefined);
}
exports.handler = async event => {
    if (event.httpMethod !== "POST") return reply(405, "Method not allowed");
    if (!/^application\/json(?:\s*;|$)/i.test(event.headers?.["content-type"] || "")) return reply(415, "Expected JSON");
    if (!event.body || event.body.length > 24000) return reply(400, "Invalid request");
    let data;
    try { data = JSON.parse(event.body); } catch { return reply(400, "Invalid request"); }
    if (!data || typeof data !== "object") return reply(400, "Invalid request");
    if (data.website) return reply(200, "Message sent successfully!");
    const { name, email, message } = data;
    if ([name,email,message].some(v => typeof v !== "string" || !v.trim()) || name.length > 100 || email.length > 254 || message.length > 3000 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return reply(400, "Please check your contact details and message length.");
    const requestId = randomUUID();
    let stage = "mongo_connect";
    try {
        const db = await database();
        stage = "rate_limit";
        const ip = event.headers?.["x-nf-client-connection-ip"];
        if (!ip) return reply(503, "Please try again later.");
        const windowMs = 15 * 60 * 1000;
        const now = Date.now();
        const bucket = Math.floor(now / windowMs);
        const limits = db.collection("contact_rate_limits");
        await limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
        const key = createHash("sha256").update(ip + ":" + bucket).digest("hex");
        const filter = { _id: key };
        const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } };
        let limit;
        try {
            limit = await limits.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" });
        } catch (error) {
            if (error.code !== 11000) throw error;
            limit = await limits.findOneAndUpdate(filter, update, { returnDocument: "after" });
        }
        if (!limit || limit.count > 5) return reply(429, "Too many messages. Please try again later.", { "Retry-After": String(Math.ceil(((bucket + 1) * windowMs - now) / 1000)) });
        stage = "mongo_insert";
        const contacts = db.collection("contacts");
        const contact = { name: name.trim(), email: email.trim(), message: message.trim(), createdAt: new Date(), notificationStatus: "pending" };
        const saved = await contacts.insertOne(contact);
        let notificationStatus = "failed";
        try {
            if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) throw Object.assign(new Error("Missing Telegram configuration"), { code: "MISSING_TELEGRAM_CONFIG" });
            const text = ["New portfolio enquiry", "", "Name: " + contact.name, "Email: " + contact.email, "", contact.message, "", contact.createdAt.toISOString()].join("\n");
            const result = await fetch("https://api.telegram.org/bot" + process.env.TELEGRAM_BOT_TOKEN + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text, link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(4000) });
            if (result.ok && (await result.json()).ok) notificationStatus = "sent";
            else console.error(JSON.stringify({ event: "telegram_rejected", requestId, httpStatus: result.status }));
        } catch (error) { diagnostic("telegram_send", error, requestId); }
        await contacts.updateOne({ _id: saved.insertedId }, { $set: { notificationStatus } }).catch(error => diagnostic("mongo_notification_update", error, requestId));
        return reply(200, "Message sent successfully!");
    } catch (error) { diagnostic(stage, error, requestId); return reply(500, "Unable to send message. Please try again."); }
};
