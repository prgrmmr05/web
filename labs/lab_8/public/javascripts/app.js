var main = function () {
    "use strict";

    var services = [], masters = [], categories = [];

    var organizeByCategories = function (objects) {
        var organized = [], ids = [];
        objects.forEach(function (obj) {
            var cats = obj.categories || [];
            cats.forEach(function (cat) {
                if (ids.indexOf(cat.id) === -1) {
                    ids.push(cat.id);
                    organized.push({ name: cat.name, services: [obj] });
                } else {
                    organized.forEach(function (g) { if (g.name === cat.name) g.services.push(obj); });
                }
            });
        });
        return organized;
    };

    var organizeByProp = function (objects, prop, isDate) {
        var organized = [], values = [];
        objects.forEach(function (obj) {
            var val = isDate ? (obj.datetime ? obj.datetime.split("T")[0] : "Без даты") : obj[prop];
            if (values.indexOf(val) === -1) {
                values.push(val);
                organized.push({ name: val, services: [obj] });
            } else {
                organized.forEach(function (g) { if (g.name === val) g.services.push(obj); });
            }
        });
        return organized;
    };

    var refreshData = function (callback) {
        $.getJSON("/services.json", function (s) {
            services = s;
            $.getJSON("/masters.json", function (m) {
                masters = m;
                $.getJSON("/categories.json", function (c) {
                    categories = c;
                    if (callback) callback();
                });
            });
        });
    };

    function renderService(s) {
        var $i = $("<div class='service-item'>");
        var displayDate = s.datetime ? s.datetime.replace("T", " ").substring(0, 16) : "---";
        $i.append("<h3>" + s.title + "</h3>");
        $i.append("<p>Мастер: <strong>" + s.master_name + "</strong> | Цена: " + s.price + " р.</p>");
        $i.append("<p>Дата: " + displayDate + "</p>");
        var $t = $("<div>");
        if (s.categories) {
            s.categories.forEach(function (c) {
                $t.append($("<span class='category-tag'>").text(c.name));
            });
        }
        $i.append($t);
        $("main .content").append($i);
    }

    function renderGroups(groups) {
        groups.forEach(function (g) {
            $("main .content").append($("<h2 class='g-title'>").text(g.name));
            g.services.forEach(renderService);
        });
    }

    function showError(message) {
        alert("Ошибка валидации: " + message);
    }

    function validateMasterName(name) {
        if (!name || name.trim() === "") {
            showError("Имя мастера не может быть пустым");
            return false;
        }
        if (name.length > 50) {
            showError("Имя мастера не может быть длиннее 50 символов");
            return false;
        }
        return true;
    }

    function validateCategoryName(name) {
        if (!name || name.trim() === "") {
            showError("Название категории не может быть пустым");
            return false;
        }
        if (name.length > 50) {
            showError("Название категории не может быть длиннее 50 символов");
            return false;
        }
        return true;
    }

    function validateService(data) {
        if (!data.title || data.title.trim() === "") {
            showError("Название услуги не может быть пустым");
            return false;
        }
        if (data.title.length > 100) {
            showError("Название услуги не может быть длиннее 100 символов");
            return false;
        }
        
        if (!data.master_id) {
            showError("Необходимо выбрать мастера");
            return false;
        }
        
        if (!data.price || isNaN(data.price) || data.price <= 0) {
            showError("Цена должна быть положительным числом");
            return false;
        }
        if (data.price > 1000000) {
            showError("Цена не может превышать 1 000 000");
            return false;
        }
        
        if (data.datetime) {
            var selectedDate = new Date(data.datetime);
            var now = new Date();
            if (selectedDate < now) {
                showError("Дата не может быть в прошлом");
                return false;
            }
        }
        
        return true;
    }

    function setupAdmin() {
        $("main .content").empty();
        var $cont = $("<div>").addClass("admin-panel");

        var $mSec = $("<div class='admin-sec'><h3>Мастера</h3></div>");
        var $mInp = $("<input placeholder='Новый мастер' maxlength='50'>");
        var $mBtn = $("<button>Добавить</button>").on("click", function () {
            if (!validateMasterName($mInp.val())) return;
            $.post("/masters", { name: $mInp.val().trim() }, function () {
                $mInp.val("");
                refreshData(setupAdmin);
            });
        });
        var $mEditBtn = $("<button style='background:#9b59b6; color:white'>ПРАВИТЬ МАСТЕРОВ</button>").on("click", function () {
            $("main .content").empty();
            masters.forEach(function (m) {
                var $d = $("<div class='admin-sec'>");
                var $i = $("<input maxlength='50'>").val(m.name);
                var $upd = $("<button>OK</button>").on("click", function () {
                    if (!validateMasterName($i.val())) return;
                    $.ajax({
                        url: "/masters/" + m.id,
                        type: "PUT",
                        data: { name: $i.val().trim() },
                        success: function () { refreshData(setupAdmin); }
                    });
                });
                var $del = $("<button class='delete-btn'>X</button>").on("click", function () {
                    if (confirm("Удалить мастера?")) {
                        $.ajax({
                            url: "/masters/" + m.id,
                            type: "DELETE",
                            success: function () { refreshData(setupAdmin); }
                        });
                    }
                });
                $("main .content").append($d.append($i).append($upd).append($del));
            });
            $("main .content").append($("<button>Назад</button>").on("click", setupAdmin));
        });
        $mSec.append($mInp).append($mBtn).append($mEditBtn);

        var $cSec = $("<div class='admin-sec'><h3>Категории</h3></div>");
        var $cInp = $("<input placeholder='Новая категория' maxlength='50'>");
        var $cBtn = $("<button>Добавить</button>").on("click", function () {
            if (!validateCategoryName($cInp.val())) return;
            $.post("/categories", { name: $cInp.val().trim() }, function () {
                $cInp.val("");
                refreshData(setupAdmin);
            });
        });
        var $cEditBtn = $("<button style='background:#9b59b6; color:white'>ПРАВИТЬ КАТЕГОРИИ</button>").on("click", function () {
            $("main .content").empty();
            categories.forEach(function (cat) {
                var $d = $("<div class='admin-sec'>");
                var $i = $("<input maxlength='50'>").val(cat.name);
                var $upd = $("<button>OK</button>").on("click", function () {
                    if (!validateCategoryName($i.val())) return;
                    $.ajax({
                        url: "/categories/" + cat.id,
                        type: "PUT",
                        data: { name: $i.val().trim() },
                        success: function () { refreshData(setupAdmin); }
                    });
                });
                var $del = $("<button class='delete-btn'>X</button>").on("click", function () {
                    if (confirm("Удалить категорию?")) {
                        $.ajax({
                            url: "/categories/" + cat.id,
                            type: "DELETE",
                            success: function () { refreshData(setupAdmin); }
                        });
                    }
                });
                $("main .content").append($d.append($i).append($upd).append($del));
            });
            $("main .content").append($("<button>Назад</button>").on("click", setupAdmin));
        });
        $cSec.append($cInp).append($cBtn).append($cEditBtn);

        var $sSec = $("<div class='admin-sec'><h3>Новая запись</h3></div>");
        var $sTitle = $("<input placeholder='Название' maxlength='100'>");
        var $mSel = $("<select>").append($("<option value=''>Выберите мастера</option>"));
        masters.forEach(function (m) {
            $mSel.append($("<option>").val(m.id).text(m.name));
        });
        var $sPrice = $("<input type='number' placeholder='Цена' min='1' max='1000000' step='1'>");
        var $sDate = $("<input type='datetime-local' min='" + new Date().toISOString().slice(0, 16) + "'>");
        var $dual = $("<div class='dual-list'>");
        var $av = $("<select multiple>");
        categories.forEach(function (c) {
            $av.append($("<option>").val(c.id).text(c.name));
        });
        var $sl = $("<select multiple>");
        var $br = $("<button type='button'>→</button>").on("click", function () { $av.find(":selected").appendTo($sl); });
        var $bl = $("<button type='button'>←</button>").on("click", function () { $sl.find(":selected").appendTo($av); });
        $dual.append($av).append($("<div>").append($br).append($bl)).append($sl);
        var $save = $("<button class='save-all'>СОХРАНИТЬ</button>").on("click", function () {
            var catIds = [];
            $sl.find("option").each(function () { catIds.push($(this).val()); });
            var data = {
                title: $sTitle.val(),
                master_id: $mSel.val(),
                price: parseInt($sPrice.val()),
                datetime: $sDate.val(),
                category_ids: catIds
            };
            
            if (!validateService(data)) return;
            
            $.ajax({
                url: "/services",
                type: "POST",
                data: JSON.stringify(data),
                contentType: "application/json",
                success: function () {
                    refreshData(function () { $(".tabs a:first span").trigger("click"); });
                }
            });
        });
        $sSec.append($sTitle).append($mSel).append($sPrice).append($sDate).append($dual).append($save);

        var $editAllBtn = $("<button style='margin-top:20px; background:#e67e22; color:white; width:100%'>РЕДАКТИРОВАТЬ ЗАПИСИ</button>").on("click", function () {
            $("main .content").empty();
            services.forEach(function (s) {
                var $box = $("<div class='admin-sec' style='border:1px solid #999; padding:10px;'>");
                var $t = $("<input maxlength='100'>").val(s.title);
                var $p = $("<input type='number' min='1' max='1000000' step='1'>").val(s.price);
                var $d = $("<input type='datetime-local' min='" + new Date().toISOString().slice(0, 16) + "'>").val(s.datetime ? s.datetime.substring(0, 16) : "");
                var $ms = $("<select>");
                masters.forEach(function (m) {
                    var $o = $("<option>").val(m.id).text(m.name);
                    if (m.name === s.master_name) $o.attr("selected", "selected");
                    $ms.append($o);
                });
                var $dlE = $("<div class='dual-list'>");
                var $avE = $("<select multiple>");
                var $slE = $("<select multiple>");
                var selectedIds = (s.categories || []).map(function (c) { return c.id; });
                categories.forEach(function (cat) {
                    var $opt = $("<option>").val(cat.id).text(cat.name);
                    if (selectedIds.indexOf(cat.id) !== -1) $slE.append($opt);
                    else $avE.append($opt);
                });
                var $brE = $("<button>→</button>").on("click", function () { $avE.find(":selected").appendTo($slE); });
                var $blE = $("<button>←</button>").on("click", function () { $slE.find(":selected").appendTo($avE); });
                $dlE.append($avE).append($("<div>").append($brE).append($blE)).append($slE);

                var $upd = $("<button style='background:green; color:white'>OK</button>").on("click", function () {
                    var cIds = [];
                    $slE.find("option").each(function () { cIds.push($(this).val()); });
                    var data = {
                        title: $t.val(),
                        master_id: $ms.val(),
                        price: parseInt($p.val()),
                        datetime: $d.val(),
                        category_ids: cIds
                    };
                    
                    if (!validateService(data)) return;
                    
                    $.ajax({
                        url: "/services/" + s.id,
                        type: "PUT",
                        data: JSON.stringify(data),
                        contentType: "application/json",
                        success: function () { refreshData(setupAdmin); }
                    });
                });
                var $del = $("<button class='delete-btn'>DEL</button>").on("click", function () {
                    if (confirm("Удалить запись?")) {
                        $.ajax({
                            url: "/services/" + s.id,
                            type: "DELETE",
                            success: function () { refreshData(setupAdmin); }
                        });
                    }
                });
                $box.append($("<strong>").text(s.title)).append($t).append($ms).append($p).append($d).append($dlE).append($upd).append($del);
                $("main .content").append($box);
            });
            $("main .content").append($("<button>Назад</button>").on("click", setupAdmin));
        });

        $cont.append($mSec).append($cSec).append($sSec).append($editAllBtn);
        $("main .content").append($cont);
    }

    $(".tabs a span").on("click", function () {
        $(".tabs a span").removeClass("active");
        $(this).addClass("active");
        $("main .content").empty();
        var t = $(this).text();
        if (t === "Новые") services.slice().reverse().forEach(renderService);
        else if (t === "Старые") services.forEach(renderService);
        else if (t === "По категориям") renderGroups(organizeByCategories(services));
        else if (t === "По датам") renderGroups(organizeByProp(services, "datetime", true));
        else if (t === "По мастерам") renderGroups(organizeByProp(services, "master_name", false));
        else if (t === "УПРАВЛЕНИЕ") setupAdmin();
        return false;
    });

    refreshData(function () { $(".tabs a:first-child span").trigger("click"); });
};
$(document).ready(main);