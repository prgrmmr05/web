var main = function (toDoObjects) {
    "use strict";
    // Преобразование объектов в массив строк для вкладок Новые/Старые
    var toDos = toDoObjects.map(function (toDo) {
        return toDo.description;
    });

    // Функция группировки по тегам
    var organizeByTags = function (toDoObjects) {
        var tags = [];
        var tagObjects = [];

        toDoObjects.forEach(function (toDo) {
            toDo.tags.forEach(function (tag) {
                if (tags.indexOf(tag) === -1) {
                    tags.push(tag);
                    tagObjects.push({ "name": tag, "toDos": [toDo.description] });
                } else {
                    tagObjects.forEach(function (obj) {
                        if (obj.name === tag) { obj.toDos.push(toDo.description); }
                    });
                }
            });
        });
        return tagObjects;
    };

    $(".tabs a span").toArray().forEach(function (element) {
        $(element).on("click", function () {
            var $element = $(element), $content;
            $(".tabs a span").removeClass("active");
            $element.addClass("active");
            $("main .content").empty();

            if ($element.parent().is(":nth-child(1)")) {
                $content = $("<ul>");
                for (var i = toDos.length - 1; i >= 0; i--) {
                    $content.append($("<li>").text(toDos[i]));
                }
            } else if ($element.parent().is(":nth-child(2)")) {
                $content = $("<ul>");
                toDos.forEach(function (todo) {
                    $content.append($("<li>").text(todo));
                });
            } else if ($element.parent().is(":nth-child(3)")) {
                // ВКЛАДКА ТЕГИ
                var organizedByTag = organizeByTags(toDoObjects);
                organizedByTag.forEach(function (tag) {
                    $("main .content").append($("<h3>").text(tag.name));
                    var $ul = $("<ul>");
                    tag.toDos.forEach(function (desc) {
                        $ul.append($("<li>").text(desc));
                    });
                    $("main .content").append($ul);
                });
            } else if ($element.parent().is(":nth-child(4)")) {
                // ДОБАВИТЬ (с тегами)
                $content = $("<div>");
                $content.append($("<p>").text("Описание:"));
                var $input = $("<input>");
                $content.append($input).append($("<p>").text("Теги:"));
                var $input_tags = $("<input>");
                var $button = $("<button>").text("+");
                
                $button.on("click", function () {
                    if ($input.val() !== "") {
                        var desc = $input.val();
                        var tags = $input_tags.val().split(",");
                        toDos.push(desc);
                        toDoObjects.push({ "description": desc, "tags": tags });
                        $input.val(""); $input_tags.val("");
                    }
                });
                $content.append($input_tags).append($button);
            }
            $("main .content").append($content);
            return false;
        });
    });
    $(".tabs a:first-child span").trigger("click");
};

$(document).ready(function () {
    // Загрузка из JSON
    $.getJSON("todos.json", function (toDoObjects) {
        main(toDoObjects);
    });
});