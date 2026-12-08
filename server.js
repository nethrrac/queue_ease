
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const supabase = require("./supabase");

const app = express();

app.use(cors());
app.use(express.json());

const TABLE = "queue_tokens";

// 1. Display QueueEase homepage
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

// 2. Serve frontend CSS and JavaScript
app.get("/style.css", (req, res) => {
    res.sendFile(path.join(__dirname, "style.css"));
});

app.get("/script.js", (req, res) => {
    res.sendFile(path.join(__dirname, "script.js"));
});

// 3. Get all tokens
app.get("/api/tokens", async (req, res) => {
    const { data, error } = await supabase
        .from(TABLE)
        .select("*")
        .order("token_number", { ascending: true });

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json(data);
});

// 4. Generate a token
app.post("/api/tokens", async (req, res) => {
    const customer_name = String(req.body.customer_name || "")
        .trim()
        .toLowerCase();

    const phone = req.body.phone || null;

    if (!customer_name) {
        return res.status(400).json({
            error: "Customer email is required."
        });
    }

    const { data: existingTokens, error: checkError } = await supabase
        .from(TABLE)
        .select("*")
        .in("status", ["waiting", "serving"]);

    if (checkError) {
        return res.status(500).json({ error: checkError.message });
    }

    const existingToken = existingTokens.find(token =>
        String(token.customer_name).trim().toLowerCase() === customer_name
    );

    if (existingToken) {
        return res.json([existingToken]);
    }

    const { data: latestToken, error: fetchError } = await supabase
        .from(TABLE)
        .select("token_number")
        .order("token_number", { ascending: false })
        .limit(1);

    if (fetchError) {
        return res.status(500).json({ error: fetchError.message });
    }

    const nextToken = latestToken.length > 0
        ? latestToken[0].token_number + 1
        : 1;

    const { data, error } = await supabase
        .from(TABLE)
        .insert([{
            customer_name,
            phone,
            token_number: nextToken,
            status: "waiting"
        }])
        .select();

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json(data);
});

// 5. Cancel a user's waiting token
app.post("/api/tokens/cancel", async (req, res) => {
    const customer_name = String(req.body.customer_name || "")
        .trim()
        .toLowerCase();

    if (!customer_name) {
        return res.status(400).json({
            error: "Customer email is required."
        });
    }

    const { data: tokens, error: findError } = await supabase
        .from(TABLE)
        .select("*")
        .eq("status", "waiting");

    if (findError) {
        return res.status(500).json({ error: findError.message });
    }

    const myToken = tokens.find(token =>
        String(token.customer_name).trim().toLowerCase() === customer_name
    );

    if (!myToken) {
        return res.status(404).json({
            error: "No waiting token found to cancel."
        });
    }

    const { data, error } = await supabase
        .from(TABLE)
        .update({ status: "cancelled" })
        .eq("id", myToken.id)
        .eq("status", "waiting")
        .select();

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json(data);
});

// 6. Admin calls the next waiting token
app.post("/api/tokens/call-next", async (req, res) => {
    const { data: currentTokens, error: currentError } = await supabase
        .from(TABLE)
        .select("*")
        .eq("status", "serving");

    if (currentError) {
        return res.status(500).json({ error: currentError.message });
    }

    if (currentTokens.length > 0) {
        return res.status(400).json({
            error: "Complete the currently serving token first."
        });
    }

    const { data: waitingTokens, error: waitingError } = await supabase
        .from(TABLE)
        .select("*")
        .eq("status", "waiting")
        .order("token_number", { ascending: true })
        .limit(1);

    if (waitingError) {
        return res.status(500).json({ error: waitingError.message });
    }

    if (waitingTokens.length === 0) {
        return res.status(404).json({
            error: "There are no waiting tokens."
        });
    }

    const nextToken = waitingTokens[0];

    const { data, error } = await supabase
        .from(TABLE)
        .update({ status: "serving" })
        .eq("id", nextToken.id)
        .eq("status", "waiting")
        .select();

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json(data);
});

// 7. Admin completes the currently serving token
app.post("/api/tokens/complete", async (req, res) => {
    const { data: servingTokens, error: findError } = await supabase
        .from(TABLE)
        .select("*")
        .eq("status", "serving")
        .order("token_number", { ascending: true })
        .limit(1);

    if (findError) {
        return res.status(500).json({ error: findError.message });
    }

    if (servingTokens.length === 0) {
        return res.status(404).json({
            error: "No token is currently being served."
        });
    }

    const currentToken = servingTokens[0];

    const { data, error } = await supabase
        .from(TABLE)
        .update({ status: "completed" })
        .eq("id", currentToken.id)
        .eq("status", "serving")
        .select();

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json(data);
});

// 8. Start locally or export to Vercel
if (require.main === module) {
    const PORT = process.env.PORT || 3000;

    app.listen(PORT, () => {
        console.log(`QueueEase server running at http://localhost:${PORT}`);
    });
}

module.exports = app;
