var main = function () {
    "use strict";
    var services = [], masters = [], categories = [];

    // Группировки (Категории, Даты, Мастера)
    var organizeByCategories = function (objects) {
        var organized = [], names = [];
        objects.forEach(obj => {
            obj.categories.forEach(cat => {
                if (names.indexOf(cat) === -1) {
                    names.push(cat);
                    organized.push({ name: cat, services: [obj] });
                } else {
                    organized.forEach(g => { if (g.name === cat) g.services.push(obj); });
                }
            });
        });
        return organized;
    };

    var organizeByProp = function (objects, prop, isDate) {
        var organized = [], values = [];
        objects.forEach(obj => {
            var val = isDate ? obj.datetime.split("T")[0] : obj[prop];
            if (values.indexOf(val) === -1) {
                values.push(val);
                organized.push({ name: val, services: [obj] });
            } else {
                organized.forEach(g => { if (g.name === val) g.services.push(obj); });
            }
        });
        return organized;
    };

    // Обновление данных с сервера
    var refreshData = function (callback) {
        $.getJSON("/services.json", s => {
            services = s;
            $.getJSON("/masters.json", m => {
                masters = m;
                $.getJSON("/categories.json", c => {
                    categories = c;
                    if (callback) callback();
                });
            });
        });
    };

    // Отрисовка вкладок
    $(".tabs a span").on("click", function () {
        $(".tabs a span").removeClass("active");
        $(this).addClass("active");
        $("main .content").empty();

        var tab = $(this).text();
        if (tab === "Новые") services.slice().reverse().forEach(renderService);
        if (tab === "Старые") services.forEach(renderService);
        if (tab === "По категориям") renderGroups(organizeByCategories(services));
        if (tab === "По датам") renderGroups(organizeByProp(services, "datetime", true));
        if (tab === "По мастерам") renderGroups(organizeByProp(services, "master", false));
        if (tab === "УПРАВЛЕНИЕ") setupAdmin();

        return false;
    });

    function setupAdmin() {
        $("main .content").empty();
        var $cont = $("<div>").addClass("admin-panel");

        // Форма Мастера
        var $mSec = $("<div class='admin-sec'><h3>Добавить Мастера</h3></div>");
        var $mInp = $("<input placeholder='ФИО мастера'>");
        $mSec.append($mInp).append($("<button>Добавить</button>").on("click", function() {
            $.post("/masters", { name: $mInp.val() }, () => {
                refreshData(() => setupAdmin());
            });
        }));

        // Форма Категории
        var $cSec = $("<div class='admin-sec'><h3>Добавить Категорию</h3></div>");
        var $cInp = $("<input placeholder='Название категории'>");
        $cSec.append($cInp).append($("<button>Добавить</button>").on("click", function() {
            $.post("/categories", { name: $cInp.val() }, () => {
                refreshData(() => setupAdmin());
            });
        }));

        // Форма Услуги
        var $sSec = $("<div class='admin-sec'><h3>Оформить запись</h3></div>");
        $sSec.append("<input class='title' placeholder='Услуга'>");
        var $mSel = $("<select>"); 
        masters.forEach(m => $mSel.append($("<option>").text(m)));
        $sSec.append($mSel).append("<input type='number' class='price' placeholder='Цена'>");
        $sSec.append("<input type='datetime-local' class='dt'>");

        // Dual List для категорий
        var $dual = $("<div class='dual-list'>");
        var $avail = $("<select multiple>"); categories.forEach(cat => $avail.append($("<option>").text(cat)));
        var $selected = $("<select multiple>");
        var $toRight = $("<button type='button'>\u2192</button>").on("click", () => $avail.find(":selected").appendTo($selected));
        var $toLeft = $("<button type='button'>\u2190</button>").on("click", () => $selected.find(":selected").appendTo($avail));
        $dual.append($avail).append($("<div>").append($toRight).append($toLeft)).append($selected);
        
        $sSec.append("<p>Выберите категории:</p>").append($dual);
        $sSec.append($("<button class='save-all'>СОХРАНИТЬ УСЛУГУ</button>").on("click", function() {
            var selCats = []; $selected.find("option").each((i,e) => selCats.push($(e).text()));
            var data = { title: $(".title").val(), master: $mSel.val(), price: $(".price").val(), datetime: $(".dt").val(), categories: selCats };
            $.post("/services", data, () => {
                refreshData(() => $(".tabs a:first-child span").trigger("click"));
            });
        }));

        $("main .content").append($cont.append($mSec).append($cSec).append($sSec));
    }

    function renderService(s) {
        var $i = $("<div class='service-item'>");
        $i.append(`<h3>${s.title}</h3><p>Мастер: ${s.master} | Цена: ${s.price} р.</p><p>Дата: ${s.datetime.replace("T", " ")}</p>`);
        var $t = $("<div>"); s.categories.forEach(c => $t.append($("<span class='category-tag'>").text(c)));
        $("main .content").append($i.append($t));
    }

    function renderGroups(groups) {
        groups.forEach(g => {
            $("main .content").append($("<h2 class='g-title'>").text(g.name));
            g.services.forEach(renderService);
        });
    }

    refreshData(() => $(".tabs a:first-child span").trigger("click"));
};
$(document).ready(main);