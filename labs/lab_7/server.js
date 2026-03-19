const express = require("express");
const fs = require("fs");
const path = require("path");
const app = express();

app.use(express.static(__dirname + "/public"));
app.use(express.json());

const readData = (file) => JSON.parse(fs.readFileSync(path.join(__dirname, file), "utf-8"));
const saveData = (file, data) => fs.writeFileSync(path.join(__dirname, file), JSON.stringify(data, null, 2));

// получение данных
app.get("/services.json", (req, res) => res.json(readData("services.json")));
app.get("/masters.json", (еreq, res) => res.json(readData("masters.json")));
app.get("/categories.json", (req, res) => res.json(readData("categories.json")));

// сохранение
app.post("/services", (req, res) => {
    const data = readData("services.json");
    data.push(req.body);
    saveData("services.json", data);
    console.log("Услуга сохранена в файл");
    res.json({ message: "Услуга добавлена!" });
});

app.post("/masters", (req, res) => {
    const data = readData("masters.json");
    data.push(req.body.name);
    saveData("masters.json", data);
    console.log(`Мастер ${req.body.name} добавлен`);
    res.json({ message: "Мастер добавлен!" });
});

app.post("/categories", (req, res) => {
    const data = readData("categories.json");
    if (!req.body.name) {
        return res.status(400).json({ error: "Не указано название категории" });
    }
    data.push(req.body.name);
    saveData("categories.json", data);
    console.log(`Категория ${req.body.name} добавлена`);
    res.json({ message: "Категория добавлена!" });
});

app.listen(3000, () => {
    console.log("Сервер запущен: http://localhost:3000");
});
