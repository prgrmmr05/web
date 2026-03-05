var main = function (serviceObjects) {
    "use strict";

    // ПУНКТ 11: Функция группировки по многозначному свойству (категории/теги) 
    var organizeByCategories = function (objects) {
        var categories = [];
        var organized = [];

        objects.forEach(function (obj) {
            obj.categories.forEach(function (cat) {
                if (categories.indexOf(cat) === -1) {
                    categories.push(cat);
                    organized.push({ "name": cat, "services": [obj] });
                } else {
                    organized.forEach(function (group) {
                        if (group.name === cat) { group.services.push(obj); }
                    });
                }
            });
        });
        return organized;
    };

    // ПУНКТ 12: Функция группировки по однозначным свойствам
    var organizeByProperty = function (objects, propName) {
        var values = [];
        var organized = [];

        objects.forEach(function (obj) {
            var val = obj[propName];
            if (values.indexOf(val) === -1) {
                values.push(val);
                organized.push({ "name": val, "services": [obj] });
            } else {
                organized.forEach(function (group) {
                    if (group.name === val) { group.services.push(obj); }
                });
            }
        });
        return organized;
    };

    // Обработка кликов по вкладкам
    $(".tabs a span").toArray().forEach(function (element) {
        $(element).on("click", function () {
            var $element = $(element);
            $(".tabs a span").removeClass("active");
            $element.addClass("active");
            $("main .content").empty();

            // ПУНКТ 9: Вкладка "Новые" (сначала последние добавленны)
            if ($element.parent().is(":nth-child(1)")) {
                for (var i = serviceObjects.length - 1; i >= 0; i--) {
                    renderService(serviceObjects[i]);
                }
            } 
            // ПУНКТ 8: Вкладка "Старые" (по порядку добавления)
            else if ($element.parent().is(":nth-child(2)")) {
                serviceObjects.forEach(function (service) {
                    renderService(service);
                });
            } 
            // ПУНКТ 11: Группировка по многозначному свойству (Категории)
            else if ($element.parent().is(":nth-child(3)")) {
                var groups = organizeByCategories(serviceObjects);
                renderGroups(groups);
            } 
            // ПУНКТ 12: Группировка по первому однозначному свойству (Мастер)
            else if ($element.parent().is(":nth-child(4)")) {
                var groups = organizeByProperty(serviceObjects, "master");
                renderGroups(groups);
            }
            // ПУНКТ 12: Группировка по второму однозначному свойству (Цена)
            else if ($element.parent().is(":nth-child(5)")) {
                var groups = organizeByProperty(serviceObjects, "price");
                renderGroups(groups);
            }
            // ПУНКТ 7: Вкладка "Добавить"
            else if ($element.parent().is(":nth-child(6)")) {
                var $form = $("<div>").addClass("add-form");
                $form.append("<label>Название услуги:</label><input class='title'>");
                $form.append("<label>Мастер:</label><input class='master'>");
                $form.append("<label>Цена:</label><input class='price' type='number'>");
                $form.append("<label>Дата и время:</label><input class='datetime' type='datetime-local'>");
                $form.append("<label>Категории (через запятую):</label><input class='categories'>");
                var $button = $("<button>").text("Добавить услугу");

                $button.on("click", function() {
                    var newService = {
                        "title": $(".add-form .title").val(),
                        "master": $(".add-form .master").val(),
                        "price": $(".add-form .price").val(),
                        "datetime": $(".add-form .datetime").val(),
                        "categories": $(".add-form .categories").val().split(",")
                    };
                    serviceObjects.push(newService);
                    alert("Услуга добавлена!");
                    $(".add-form input").val("");
                });

                $form.append($button);
                $("main .content").append($form);
            }

            return false;
        });
    });

    // Вспомогательная функция отрисовки одной услуги (ПУНКТ 13)
    function renderService(service) {
        var $item = $("<div>").addClass("service-item");
        $item.append($("<h3>").text(service.title));
        $item.append($("<p>").html("<b>Мастер:</b> " + service.master));
        $item.append($("<p>").html("<b>Цена:</b> " + service.price + " руб."));
        $item.append($("<p>").html("<b>Время:</b> " + service.datetime));
        var $cats = $("<div>");
        service.categories.forEach(function(c) {
            $cats.append($("<span>").addClass("category-tag").text(c));
        });
        $item.append($cats);
        $("main .content").append($item);
    }

    // Вспомогательная функция отрисовки групп (ПУНКТ 14)
    function renderGroups(groups) {
        groups.forEach(function (group) {
            $("main .content").append($("<h2>").text(group.name).css("border-bottom", "2px solid #333"));
            group.services.forEach(function (service) {
                renderService(service);
            });
        });
    }

    // Активация первой вкладки при старте
    $(".tabs a:first-child span").trigger("click");
};

// ПУНКТ 2, 17: Загрузка данных из JSON и запуск main
$(document).ready(function () {
    $.getJSON("services.json", function (serviceObjects) {
        main(serviceObjects);
    });
});