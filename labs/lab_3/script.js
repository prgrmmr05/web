// П.3 — калькулятор
function runCalculator() {
    var x = parseFloat(prompt("Введите x:", ""));
    var y = parseFloat(prompt("Введите y:", ""));
    var op = prompt("Введите операцию (+, -, *, /):", "");

    var result;

    if (op == "+") result = x + y;
    else if (op == "-") result = x - y;
    else if (op == "*") result = x * y;
    else if (op == "/") {
        if (y == 0) {
            alert("Ошибка: деление на 0");
            return;
        }
        result = x / y;
    } else {
        alert("Ошибка: неверный знак операции");
        return;
    }

    alert("Результат: " + result);
}

// Задача 18 — сумма второй половины
function sumSecondHalf() {
    var n = document.getElementById("num2").value;
    if (n.length < 2) return;

    var half = Math.floor(n.length / 2);
    var sum = 0;

    for (var i = half; i < n.length; i++)
        sum += parseInt(n[i]);

    document.getElementById("res2").innerHTML = "Сумма: " + sum;
}

// Задача 17 — сумма первой половины
function sumFirstHalf() {
    var n = document.getElementById("num1").value;
    if (n.length < 2) return;

    var half = Math.floor(n.length / 2);
    var sum = 0;

    for (var i = 0; i < half; i++)
        sum += parseInt(n[i]);

    document.getElementById("res1").innerHTML = "Сумма: " + sum;
}

// П.4 — шашки 8×8, черные снизу
function drawBoard() {
    var n = 8;
    var html = "<table>";

    for (var i = 0; i < n; i++) {
        html += "<tr>";
        for (var j = 0; j < n; j++) {

            var color = (i + j) % 2 == 0 ? "light" : "dark";
            html += "<td class='" + color + "'>";

            if ((i > 4) && color == "dark")
                html += "<div class='black'></div>";

            if ((i < 3) && color == "dark")
                html += "<div class='white'></div>";

            html += "</td>";
        }
        html += "</tr>";
    }

    html += "</table>";
    document.getElementById("board").innerHTML = html;
}
