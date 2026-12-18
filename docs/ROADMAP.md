# Дорожная карта — Master Plan 1.0

**Исходные этапы 01–08** реализованы и объединены с `main` через PR #1–6. Phase 05 Fast Track объединила Recipe Editor и Library & Storage; Phase 06 Fast Track — Image Manager и первый Recipe Renderer. Phase 07 Fast Track добавляет стили, форматы и настройки предпросмотра для исходных этапов 09 и визуальной части 12. Phase 08 добавляет экспорт и печать в том же PR #7.

| Этап | Название               | Состояние                                                               |
| ---- | ---------------------- | ----------------------------------------------------------------------- |
| 01   | Foundation             | Завершён; PR #1 объединён с `main`                                      |
| 02   | Design System          | Завершён; PR #2 объединён с `main`                                      |
| 03   | App Shell              | Завершён; PR #3 объединён с `main`                                      |
| 04   | Recipe Model           | Завершён; PR #4 объединён с `main`                                      |
| 05   | Recipe Editor          | Завершён в Phase 05 Fast Track; PR #5 объединён                         |
| 06   | Library & Storage      | Завершён в Phase 05 Fast Track; PR #5 объединён                         |
| 07   | Image Manager          | Завершён в Phase 06 Fast Track; PR #6 объединён                         |
| 08   | Recipe Renderer        | Первый live renderer в Phase 06; PR #6 объединён                        |
| 09   | Themes & Customization | Phase 07 Fast Track; PR #7 открыт, ожидает review                       |
| 10   | Image Export           | Phase 08, PNG и JPEG, в PR #7                                           |
| 11   | PDF & Print Studio     | Phase 08, PDF и двусторонняя печать, в PR #7                            |
| 12   | Book Spread            | Предпросмотр в Phase 07 и раскладка брошюры A4 → A5 в Phase 08, в PR #7 |
| 13   | AI Prompt Studio       | Запланирован, не реализован                                             |
| 14   | QA & Polish            | Запланирован, не реализован                                             |
| 15   | Release 1.0            | Запланирован, не реализован                                             |

Исходные этапы 13–15 остаются запланированными.

Уточнение Phase 07.2 добавляет измеряемую DOM-пагинацию всех страниц предпросмотра и обновлённый Monochrome A4 Portrait. Техническая реализация и браузерная проверка завершены в текущем PR #7; PR ожидает review и merge. [Экспорт и печать](EXPORT_AND_PRINT.md) добавлены в Phase 08.
