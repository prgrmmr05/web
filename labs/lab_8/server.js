const express = require("express");
const mysql = require("mysql2");
const path = require("path");
const app = express();

app.set("view engine", "pug");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(__dirname + "/public"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const pool = mysql.createPool({
    host: "localhost",
    user: "root",
    password: "root",
    database: "salon_db",
    charset: "utf8mb4",
    waitForConnections: true,
    connectionLimit: 10
}).promise();




app.get("/", (req, res) => res.render("index"));

app.get("/services.json", async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT s.id, s.title, s.price, s.datetime, m.name AS master_name
            FROM services s
            JOIN masters m ON s.master_id = m.id
        `);
        for (let row of rows) {
            const [cats] = await pool.query(`
                SELECT c.id, c.name FROM categories c
                JOIN service_categories sc ON sc.category_id = c.id
                WHERE sc.service_id = ?
            `, [row.id]);
            row.categories = cats.map(c => ({ id: c.id, name: c.name }));
        }
        res.json(rows);
    } catch (e) { res.status(500).send(e.message); }
});

app.get("/masters.json", async (req, res) => {
    const [rows] = await pool.query("SELECT id, name FROM masters");
    res.json(rows);
});


app.get("/categories.json", async (req, res) => {
    const [rows] = await pool.query("SELECT id, name FROM categories");
    res.json(rows);
});

app.post("/services", async (req, res) => {
    try {
        const { title, master_id, price, datetime, category_ids } = req.body;
        const [result] = await pool.query(
            "INSERT INTO services (title, master_id, price, datetime) VALUES (?, ?, ?, ?)",
            [title, master_id, price, datetime]
        );
        if (category_ids && category_ids.length > 0) {
            const values = category_ids.map(id => [result.insertId, id]);
            await pool.query("INSERT INTO service_categories (service_id, category_id) VALUES ?", [values]);
        }
        res.json({ message: "Успех" });
    } catch (e) { res.status(500).send(e.message); }
});

app.put("/services/:id", async (req, res) => {
    try {
        const { title, master_id, price, datetime, category_ids } = req.body;
        const id = req.params.id;
        await pool.query(
            "UPDATE services SET title = ?, master_id = ?, price = ?, datetime = ? WHERE id = ?",
            [title, master_id, price, datetime, id]
        );
        await pool.query("DELETE FROM service_categories WHERE service_id = ?", [id]);
        if (category_ids && category_ids.length > 0) {
            const values = category_ids.map(cid => [id, cid]);
            await pool.query("INSERT INTO service_categories (service_id, category_id) VALUES ?", [values]);
        }
        res.json({ message: "Услуга обновлена" });
    } catch (e) { res.status(500).send(e.message); }
});

app.delete("/services/:id", async (req, res) => {
    try {
        await pool.query("DELETE FROM services WHERE id = ?", [req.params.id]);
        res.json({ message: "Удалено" });
    } catch (e) { res.status(500).send(e.message); }
});

app.post("/masters", async (req, res) => {
    try {
        await pool.query("INSERT INTO masters (name) VALUES (?)", [req.body.name]);
        res.json({ message: "Добавлен" });
    } catch (e) { res.status(500).send(e.message); }
});
app.put("/masters/:id", async (req, res) => {
    try {
        await pool.query("UPDATE masters SET name = ? WHERE id = ?", [req.body.name, req.params.id]);
        res.json({ message: "Обновлен" });
    } catch (e) { res.status(500).send(e.message); }
});
app.delete("/masters/:id", async (req, res) => {
    try {
        await pool.query("DELETE FROM masters WHERE id = ?", [req.params.id]);
        res.json({ message: "Удален" });
    } catch (e) { res.status(500).send(e.message); }
});

app.post("/categories", async (req, res) => {
    try {
        await pool.query("INSERT INTO categories (name) VALUES (?)", [req.body.name]);
        res.json({ message: "Добавлена" });
    } catch (e) { res.status(500).send(e.message); }
});
app.put("/categories/:id", async (req, res) => {
    try {
        await pool.query("UPDATE categories SET name = ? WHERE id = ?", [req.body.name, req.params.id]);
        res.json({ message: "Обновлена" });
    } catch (e) { res.status(500).send(e.message); }
});
app.delete("/categories/:id", async (req, res) => {
    try {
        await pool.query("DELETE FROM categories WHERE id = ?", [req.params.id]);
        res.json({ message: "Удалена" });
    } catch (e) { res.status(500).send(e.message); }
});

app.listen(3000, () => console.log("Сервер: http://localhost:3000"));