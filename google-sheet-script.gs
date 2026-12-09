// PRIDE FC — приём броней в Google Таблицу.
// Вставить в Google Таблице: Расширения → Apps Script → заменить всё этим кодом → Сохранить →
// Начать развертывание → Новое развертывание → Тип: Веб-приложение →
// «Запуск от имени»: Я, «У кого есть доступ»: Все → Развернуть → скопировать URL веб-приложения
// и вставить в Netlify как переменную SHEET_URL.

function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("Брони") || ss.insertSheet("Брони");
    var head = data.head, rows = data.rows || [];
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold");
      sh.setFrozenRows(1);
    }
    // текстовые колонки (ID, даты, телефоны, часы), чтобы таблица их не «исправляла»
    (data.text || []).forEach(function (c) { sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat("@"); });

    var last = sh.getLastRow();
    var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    var at = {};
    ids.forEach(function (id, i) { at[id] = i + 2; });
    var add = [];
    rows.forEach(function (r) {
      var row = at[String(r[0])];
      if (row) sh.getRange(row, 1, 1, r.length).setValues([r]); // бронь уже есть — обновляем её строку
      else { add.push(r); at[String(r[0])] = -1; }               // новая бронь — добавим в конец
    });
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, add[0].length).setValues(add);
    return out({ ok: true, updated: rows.length - add.length, added: add.length });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return out({ ok: true, info: "PRIDE FC: таблица броней на связи" });
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
