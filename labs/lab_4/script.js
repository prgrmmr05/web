// П.4: Функциональные литералы использовать нельзя, только function Name()

function renderDateTable() {
    var today = new Date();
    

    
    var months = {
        "0": "Январь", "1": "Февраль", "2": "Март", "3": "Апрель",
        "4": "Май", "5": "Июнь", "6": "Июль", "7": "Август",
        "8": "Сентябрь", "9": "Октябрь", "10": "Ноябрь", "11": "Декабрь"
    };
    
    // П.5: Ассоциативыные массив
    var days = {
        "0": "Воскресенье", "1": "Понедельник", "2": "Вторник",
        "3": "Среда", "4": "Четверг", "5": "Пятница", "6": "Суббота"
    };

    var tableHtml = "<table border='1' class='date-table'>";

    tableHtml += "<tr><td>" + today.getFullYear() + "</td><td>" + today.getDate() + "</td><td>" + months[today.getMonth()] + "</td></tr>";
    tableHtml += "<tr><td colspan='3'>" + days[today.getDay()] + "</td></tr>";
    tableHtml += "</table>";

    document.getElementById("date-container").innerHTML = tableHtml;
}

// П.8: Количество дней до сессии
function calculateSessionDays() {
    var now = new Date();
    var session = new Date(2024, 5, 10); // Июнь - 5-й индекс
    var diff = session - now;
    var daysLeft = Math.ceil(diff / 86400000);
    
    document.getElementById("session-btn").innerHTML = "До сессии: " + daysLeft + " дн.";
}

// П.9: Памятная дата в абзаце
function promptMemorableDate() {
    var input = prompt("Введите памятную дату (ГГГГ-ММ-ДД):");
    if (input) {
        var memDate = new Date(input);
        var now = new Date();
        var diffDays = Math.floor((now - memDate) / 86400000);
        
        if (diffDays > 365) {
            document.getElementById("mem-para").innerHTML = "С того момента прошло " + diffDays + " дней.";
        } else {
            document.getElementById("mem-para").innerHTML = "Дата должна быть старше одного года!";
        }
    }
}

// П.10-12: Сумма (n-2)². Ввод в одном поле. Без parseFloat.
function computeSequenceSum() {
    var rawInput = document.getElementById("seq-input").value;
    var params = rawInput.split(" "); // П.11: параметры через пробел
    
    // П.12: Number()
    var start = Number(params[0]);
    var count = Number(params[1]);

    if (isNaN(start) || isNaN(count) || params.length < 2) {
        alert("Ошибка ввода! Введите два числа через пробел.");
        return;
    }

    var totalSum = 0;
    for (var i = 0; i < count; i++) {
        var n = start + i;
        // П.10: Формула (n-2)^2 
        totalSum += Math.pow((n - 2), 2);
    }

    document.getElementById("seq-result").innerHTML = "Сумма: " + totalSum;
}

function drawCheckersBoard() {
    var n = 8;
    var darkCell = "#777";
    var lightCell = "#fff";

    var html = "<table class='checkers-table'>";
    for (var row = 0; row < n; row++) {
        html += "<tr>";
        for (var col = 0; col < n; col++) {
            var isDark = (row + col) % 2 !== 0;
            var cellClass = isDark ? "dark" : "light";
            html += "<td style='background-color:" + (isDark ? darkCell : lightCell) + ";'>";
            
            // расстановка шашек как в примере №3
            if (isDark) {
                if (row < 3) html += "<div class='white-piece'></div>";
                else if (row > 4) html += "<div class='black-piece'></div>";
            }

            html += "</td>";
        }
        html += "</tr>";
    }
    html += "</table>";

    document.getElementById("board-area").innerHTML = html;
}