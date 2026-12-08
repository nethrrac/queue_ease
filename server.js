
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const supabase = require("./supabase");

const app = express();

app.use(cors());
app.use(express.json());

const TABLE = "queue_tokens";

// 1. Test server
app.get("/", (req, res) => {
    res.send("QueueEase Server is Running!");
});

// 2. Get all tokens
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

// 3. Generate a token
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

    // Check for an existing active token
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

    // Find the latest token number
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

    // Insert token
    const { data, error } = await supabase
        .from(TABLE)
        .insert([{
            customer_name: customer_name,
            phone: phone,
            token_number: nextToken,
            status: "waiting"
        }])
        .select();

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json(data);
});

// 4. Cancel a user's waiting token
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

// 5. Admin calls the next waiting token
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

// 6. Admin completes the currently serving token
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

// 7. Start server
const PORT = 3000;

app.listen(PORT, () => {
    console.log(`QueueEase server running at http://localhost:${PORT}`);
});
