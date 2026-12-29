# TASK.md — Danh sách task theo ID
Quy tắc ghi file này xem tại `docs/CONVENTIONS.md` mục F.2. Luồng trạng thái: `TODO → IN_PROGRESS → IN_REVIEW → DONE` · nhánh: `BLOCKED`, `REOPEN`.
## FIX-097 — Khối B: quản trị thay đổi phạm vi và lý do vòng sửa (DEC-048, 2026-12-29)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/FIX-097-scope-change-revision-reasons · PR: —
- Blocked by: — (Khối A FIX-096 đã merge PR #270; sáu mặc định DEC-048 đã chốt 2026-12-29)
- Phạm vi: phân loại lý do vòng sửa nhiều lý do một lý do chính (`client_change`/`agency_error`/`scope_addition`/`other`, `other` bắt buộc ghi chú) chỉ cho `changes_requested`, append-only theo đợt, sửa phân loại cần `scope_changes.confirm` + lý do bắt buộc, hàng chờ Chưa phân loại dẫn đầu danh sách Phê duyệt Workspace (lọc `status=unclassified`, summary riêng, Portal không có); bản ghi thay đổi phạm vi riêng trên Project liên kết Approval tùy chọn, trạng thái draft/pending_client/agreed/rejected/cancelled, `agreement_kind` portal/off_portal/internal phân biệt trong dữ liệu và hiển thị, delta giờ/ngân sách/hạn trống khác 0 và âm được, chỉ agreed cộng tổng chính thức, không tự sửa budget/estimated_minutes/due_date, đối chiếu giờ gốc từ lịch sử giờ dự kiến + ngân sách hiện hành kèm điều chỉnh; gửi xác nhận email khách + tab Portal xác nhận/từ chối (từ chối bắt buộc ghi chú đúng ô, claim nguyên tử), phản hồi thông báo người đề xuất + PM; xác nhận ngoài Portal kèm nguồn và thống nhất nội bộ quyền confirm; dự án hoàn thành/huỷ không tạo mới và tự đóng đề xuất mở; lịch sử append-only + audit mọi thao tác; quyền mới `scope_changes.manage` (Owner/Admin/PM/Sales Manager) và `scope_changes.confirm` (Owner/Admin), tiền cắt ở API theo cổng tài chính, Sales vào vùng Khách hàng để vận hành, Accountant xem không vận hành, Member xem không phân loại/tạo; BI-3 đếm theo lý do chính + lượt gắn phụ + tỉ lệ chưa phân loại + sửa phân loại, drill-down theo lý do/chưa phân loại, CSV cùng đường code; giao diện vùng Giờ & phạm vi/Tài chính/Khách hàng, tab Portal, khung tĩnh hiện ngay, validation đúng ô, không shadow thẻ nội dung mới, không lồng thẻ viền, mobile không tràn; migration `2026_12_29_100001` ba bảng mới tương thích ngược; i18n EN = VI; docs PORTAL/PROJECT/BI/METRIC/UI/RBAC + DEC-048.
- Acceptance Criteria: PHPUnit xanh gồm phân loại nhiều lý do/một chính/other/sửa phân loại/hàng chờ, vòng đời thay đổi phạm vi độc lập + Portal xác nhận/từ chối/claim, ngoài Portal/nội bộ, tổng đối chiếu giờ/ngân sách, BI-3 số chốt + drill-down + CSV, ma trận quyền Sales/PM/Member/Accountant/khách và cross-tenant 404; tsc + Vitest + build xanh; parity EN = VI, quét khoá treo, byte-check; nghiệm thu bằng mắt theo checklist Khối B, máy nghiệm thu chạy `php artisan migrate`.
## FIX-096 — Đợt feedback nghiệm thu Lát 5 (2026-12-28)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/FIX-096-lat5-feedback-batch · PR: —
- Blocked by: — (Lát 5 PR #269 đã merge; mẫu danh sách Phê duyệt đã được duyệt trước khi sửa thật)
- Phạm vi: (1) khung tĩnh hiện ngay toàn hệ thống — tiêu đề/mô tả/bộ lọc/khung trang render chữ thật từ khung hình đầu, skeleton chỉ thay vùng dữ liệu đúng hình, không đẩy layout; nguyên nhân là cổng session chặn cả khung tĩnh, không phải next-intl; luật ghi vào UI_GUIDELINES §9. (2) Danh sách Phê duyệt Workspace + Portal theo mẫu đã duyệt: hàng tóm tắt bấm lọc kèm số đếm toàn dự án, tìm theo tên/file, lọc trạng thái/đợt, sắp xếp ưu tiên xử lý/hạn gần/mới/cũ, gom theo đợt (tiêu đề, chip trạng thái, tiến độ, thu/mở, đợt hoàn tất thu gọn), xem phẳng, nhóm chưa có đợt cuối, tải thêm theo đợt không cắt đợt làm đôi; API hai phía nhận `status`/`delivery_batch_id`/`search`/`sort`/`group_by=batch` + `summary` + phân trang theo đợt + danh sách đợt Portal, hết cắt âm thầm 100 yêu cầu; ưu tiên Workspace là bị yêu cầu sửa + chờ quá hạn, Portal là chờ khách quyết định hạn gần trước. (3) Portal phản hồi xong chip đợt của yêu cầu cùng đợt cập nhật ngay. (4) Nhãn đợt tự động hiện "Đợt tự động · ngày gửi" hai phía và dropdown, bỏ mã nội bộ. (5) Khối giờ tính phí chưa billed cân lại cỡ chữ, avatar cạnh tên. (6) Nút chuyển agency ở header Portal bỏ lồng thẻ. Không migration; i18n EN = VI.
- Acceptance Criteria: PHPUnit xanh phần phê duyệt gồm lọc/tìm/sắp/đếm/phân trang theo đợt/>100 yêu cầu/quyền cross-tenant; tsc + Vitest + build xanh; parity EN = VI, quét khoá treo, byte-check; nghiệm thu bằng mắt checklist bổ sung Khối A gồm tải lại trang kiểm khung tĩnh và danh sách phê duyệt nhiều đợt hai phía.
## BI-105 — Lát 5 hoàn thiện BI: lịch sử hạn phê duyệt và đợt bàn giao (DEC-045, 2026-12-25)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/BI-105-approval-history-batches-lat5 · PR: #269
- Blocked by: — (Lát 4 PR #268 đã merge)
- Nguồn: kế hoạch lớn hoàn thiện BI trước Chatbot (DEC-045) Lát 5 + mặc định câu hỏi 6 đã chốt: không chọn đợt thì tự tạo đợt cho mỗi lần gửi.
- Phạm vi: bảng `delivery_batches` (đợt bàn giao gom file/phiên bản/mốc một lần gửi; yêu cầu phê duyệt thuộc một đợt; gửi chọn đợt có sẵn, đặt tên đợt mới, hoặc tự tạo đợt mỗi lần gửi; trạng thái đợt suy ra lúc đọc — hoàn tất chỉ khi mọi yêu cầu đã duyệt, một file bị yêu cầu sửa thì đợt chưa hoàn tất) + `approval_due_date_changes` (mỗi lần đổi hạn ghi hạn cũ/hạn mới/lý do/người đổi, cùng transaction với đổi hạn + reset dấu nhắc) + cột `delivery_batch_id`/`original_due_date`/`due_history_tracked_at` trên `approval_requests` qua migration `2026_12_25_100004` MySQL-safe chạy lại được, index ngắn; dữ liệu cũ không lịch sử/đợt báo chưa đo được, không bịa, không backfill hạn gốc; BI-3 thêm đúng hạn gốc và đúng hạn cuối tách riêng kèm số lần gia hạn (tổng/yêu cầu có gia hạn/tối đa), vòng sửa đo theo đợt (đợt 1 yêu cầu sửa, đợt 2 duyệt = 2 đợt; chuỗi chứa yêu cầu cũ không đợt = chưa đo được, loại khỏi trung bình), chất lượng dữ liệu thêm số dòng cũ thiếu lịch sử/đợt, CSV khách/dự án/xu hướng thêm cột hạn gốc/chưa đo/gia hạn, drill-down thêm hạn gốc/gia hạn/đợt; chỉ số yêu cầu lặp giữ để đối chiếu, ghi rõ là số yêu cầu không phải vòng sửa; giao diện chi tiết dự án (chọn đợt khi gửi, lý do khi đổi hạn, chip đợt + hạn gốc + lịch sử hạn) và Portal khách (chip đợt + lịch sử), BI-3 thẻ đúng hạn cuối kèm gốc/gia hạn/chưa đo + khối vòng sửa theo đợt, bảng/thẻ mobile; quyền giữ nguyên (`portal.approvals.manage` gửi/đổi hạn/tạo đợt, tiền theo `invoices.view` tách riêng, cross-tenant 404/422); i18n EN = VI; docs PORTAL/BI/METRIC/UI.
- Kèm ba sửa ghi nhận: (1) trang Bổ sung chi phí giờ lỗi khi vừa mở — nguyên nhân giờ nội bộ (Lát 2) không có dự án, API trả `project: null` nhưng trang đọc `project.name`; sửa type nullable + nhãn hoạt động nội bộ ở cả bảng và hộp xem trước, API bổ sung tên mục hoạt động riêng; (2) tên trong bảng/thẻ danh sách toàn hệ thống giảm semibold/bold xuống font-medium; (3) danh sách nghỉ xếp chờ xác nhận trước, đã xác nhận, từ chối, huỷ cuối, trong nhóm ngày mới trước; rà soát cùng mẫu: ngày lễ đang hoạt động trước đã huỷ, phê duyệt nội bộ chờ trước mới nhất sau (Portal đã đúng), lời mời chỉ liệt kê đang chờ nên giữ nguyên.
- Acceptance Criteria: PHPUnit xanh gồm đổi hạn 2 lần đúng hạn gốc sai/đúng hạn cuối đúng + gia hạn = 2, đợt 1 sửa đợt 2 duyệt vòng = 2, đợt nhiều file một file bị sửa chưa hoàn tất, dữ liệu cũ chưa đo được, quyền/cross-tenant, sort nghỉ, backfill giờ nội bộ; tsc + Vitest + build xanh; parity EN = VI, quét khoá treo; nghiệm thu bằng mắt theo checklist Lát 5, máy nghiệm thu chạy `php artisan migrate`.
## BI-104 — Lát 4 hoàn thiện BI: sức chứa thật lịch làm việc và nghỉ (DEC-045, 2026-12-25)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/BI-104-leave-capacity-lat4 · PR: #268
- Blocked by: — (Lát 3 PR #267 đã merge)
- Nguồn: kế hoạch lớn hoàn thiện BI trước Chatbot (DEC-045) Lát 4, mục 7 biên + câu hỏi 5 mặc định đã chốt: nghỉ ghi nhận và Owner/Admin xác nhận tối giản, chưa workflow nhiều cấp.
- Phạm vi: lịch làm việc mặc định agency + ghi đè thành viên (`work_schedules`, phút theo thứ ISO 1–7; agency mới và agency hiện có mặc định T2–T6 8 giờ, thành viên sức chứa tuần khác 2400 được ghi đè trải T2–T6 nên số không đổi sau migrate; sửa `weekly_capacity_minutes` ở màn đơn giá ghi lại ghi đè trải T2–T6, lịch ghi đè đồng bộ ngược tổng tuần); ngày lễ agency (`holidays`, phút/ngày trống = cả ngày lịch, huỷ/kích hoạt lại); nghỉ phép/nghỉ không lương/làm bù (`leave_records`, thành viên tự ghi chờ xác nhận, Owner/Admin xác nhận/từ chối/tạo/sửa cho người khác, làm bù bắt buộc phút/ngày); sức chứa kỳ = giờ lịch − lễ − nghỉ đã xác nhận + làm bù đã xác nhận, ưu tiên theo ngày lễ trước, nghỉ chặn ở phần ngày lịch còn lại, làm bù cộng trên cùng, không âm, nghỉ trùng lễ không trừ đôi; ví dụ lịch 40 giờ − nghỉ 8 giờ = 32 giờ, cam kết 30 giờ = 93,8%; thiếu lịch trả null + `capacity_complete: false` + lý do `missing_schedule`, tổng agency/nhóm/xu hướng null thay vì tổng một phần, không bằng 0, lịch toàn 0 là 0 thật; nghỉ chờ xác nhận báo riêng chưa trừ; tích hợp màn Sức chứa tuần, BI-2 người/nhóm/xu hướng/cam kết tuần/chất lượng dữ liệu, drill-down bản ghi sức chứa, CSV người/nhóm/xu hướng/nghỉ; quyền `leave.manage` Owner/Admin, PM xem sức chứa và nghỉ toàn đội không tiền, Member/Sales/Accountant chỉ bản ghi của mình, Sales/Accountant vẫn bị chặn màn sức chứa/BI (thiếu `workload.view`), tab sức chứa ẩn khi không quyền, link trực tiếp 403; trang Giờ công → Lịch & nghỉ (bảng desktop/thẻ mobile, skeleton đúng hình, dropdown portal), i18n EN = VI; docs TIME/BI/METRIC/LOCAL_RUN_GUIDE; migration `2026_12_25_100003` MySQL-safe chạy lại được, index ngắn.
- Acceptance Criteria: PHPUnit xanh gồm ví dụ 40−8=32 và 93,8%, trùng lễ/nghỉ/làm bù, chờ/từ chối/huỷ không trừ, thiếu lịch null/chưa đầy đủ, ghi đè/mặc định, ma trận quyền mọi vai trò trên API/drill/CSV, cross-tenant 404; tsc + Vitest + build xanh; parity EN = VI, quét khoá treo; nghiệm thu bằng mắt theo checklist Lát 4, máy nghiệm thu chạy `php artisan migrate`.
## BI-103 — Lát 3 hoàn thiện BI: chi phí vận hành agency + lợi nhuận vận hành (DEC-045, 2026-12-25)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/BI-103-operating-costs-lat3 · PR: #267
- Blocked by: — (Lát 2 PR #266 đã merge)
- Nguồn: kế hoạch lớn hoàn thiện BI trước Chatbot (DEC-045) Lát 3, mặc định mục 4/7/8: không phân bổ chính thức vào dự án, chỉ trừ lớp lợi nhuận vận hành; tiền vận hành Owner-only.
- Phạm vi: sổ `operating_costs` theo kỳ (mặt bằng/phần mềm/marketing/thiết bị/dịch vụ ngoài/khác, kỳ từ–đến + ngày chi, gốc + quy đổi tay, huỷ/kích hoạt lại riêng từng kỳ không xoá cứng) + mẫu định kỳ `operating_cost_templates` tháng/quý sinh bản ghi thật từng kỳ (idempotent, kỳ đã huỷ không sinh lại, sửa mẫu chỉ ảnh hưởng kỳ sinh sau, sửa bản ghi không sửa ngược kỳ khác/mẫu) qua migration `2026_12_25_100001` MySQL-safe chạy lại được, index ngắn; cờ `includes_staff_cost` + cảnh báo đếm trùng khi kỳ có giờ nội bộ; BI lớp lợi nhuận vận hành = lợi nhuận dự án − giờ nội bộ − vận hành (ví dụ 5.600 − 800 − 1.200 = 3.600) ở payload lợi nhuận dự án + `GET /bi/operating-profit` + drill-down + CSV, thiếu bản ghi vận hành trả null + `complete: false` kèm lý do (chưa ghi/phủ tháng một phần/thiếu giờ nội bộ/thiếu snapshot), không bằng 0; chất lượng dữ liệu thêm phủ tháng + đếm trùng; quyền `operating_costs.view/manage` Owner-only (không vai trò nào khác giữ) trên API/drill-down/CSV/UI, sidebar ẩn menu không quyền, link trực tiếp 403; trang Chi phí vận hành (bảng desktop/thẻ mobile, skeleton đúng hình, dropdown portal không clipped) + khối lợi nhuận vận hành trong Phân tích kinh doanh; i18n EN = VI; docs BI/METRIC.
- Acceptance Criteria: PHPUnit xanh gồm ví dụ 5.600−800−1.200=3.600, mẫu tháng/quý sinh/sửa/huỷ riêng + không sinh lại kỳ huỷ, thiếu dữ liệu null/incomplete, đếm trùng, quyền Owner-only mọi vai trò còn lại trên API/drill/CSV, cross-tenant 404; tsc + Vitest + build xanh; parity EN = VI, quét khoá treo; nghiệm thu bằng mắt theo checklist Lát 3, máy nghiệm thu chạy `php artisan migrate`.
## BI-102 — Lát 2 hoàn thiện BI: giờ nội bộ + bố cục Chi tiết dự án 5 vùng (DEC-045, DEC-047, 2026-12-24)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/BI-102-internal-hours-lat2 · PR: #266
- Blocked by: — (Lát 1 PR #265 đã merge)
- Nguồn: kế hoạch lớn hoàn thiện BI trước Chatbot (DEC-045) Lát 2, tám câu hỏi chốt theo mặc định; nhận xét nghiệm thu Lát 1 2026-12-24 trang Chi tiết dự án rối, đề xuất bố cục 5 vùng đã chốt tạm kèm bốn mặc định mục 7 (DEC-047), gộp triển khai cùng Lát 2 không tách riêng.
- Phạm vi: `time_entries.entry_type` project/internal qua migration `2026_12_24_100002` MySQL-safe chạy lại được; giờ nội bộ không dự án/task, không tính phí khách, snapshot chi phí, danh mục chuẩn 8 hoạt động + mục riêng theo agency (tắt không xoá, `time.activities.manage`), gắn khách/lead tuỳ chọn không thành chi phí dự án; tự ghi/sửa của mình, Owner/Admin sửa/xoá giờ nội bộ người khác bắt buộc lý do + audit; chuyển đổi project↔internal khi chưa billed; BI-2 tách giờ dự án tính phí/không tính phí/nội bộ ở người/nhóm/xu hướng/drill-down/CSV, chi phí vận hành giờ nội bộ Owner-only, thiếu snapshot báo thiếu không bằng 0, lọc khách gồm giờ nội bộ gắn khách; giờ nội bộ bị chặn khỏi chưa-billed/sinh hoá đơn/lợi nhuận; Chi tiết dự án 5 vùng Tổng quan/Công việc/Giờ & phạm vi/Khách hàng/Tài chính + dải sức khỏe + thanh neo theo vai trò, cổng `projects.finance.view` cắt tiền payload dự án ở máy chủ, Member xem phạm vi không tiền cắt dòng của mình, Sales không thấy vùng giờ; trang Giờ công lọc/tổng 3 loại + dialog ghi giờ hai hình dạng + quản lý danh mục; i18n EN = VI; docs TIME/BI/METRIC/UI + DEC-047.
- Ghi chú nghiệm thu 2026-12-24 (đạt toàn bộ, sửa riêng cùng branch): cột Giờ công đổi Công việc (tên việc chính, dự án phụ, ghi chú một dòng cắt + tooltip); dropdown sửa giờ nội bộ hiện tên mục riêng đã tắt thay vì `custom:<id>`; bảng BI giảm đậm semibold→medium; giá trị chi tiết dự án 14px semibold; xoá dự án nhập đúng tên dự án + API kiểm `confirmation_name`; sidebar ẩn menu không có quyền (link trực tiếp vẫn 403); thanh neo vùng dính sát đỉnh vùng cuộn không che giao diện.
- Acceptance Criteria: PHPUnit xanh gồm ví dụ Accountant 20h × 18 = 360 chi phí vận hành không giảm lợi nhuận dự án, quyền sửa người khác + lý do + audit, cổng vùng theo vai trò, CSV/drill-down cắt tiền; tsc + Vitest + build xanh; parity EN = VI, quét khoá treo; nghiệm thu bằng mắt theo checklist Lát 2, máy nghiệm thu chạy `php artisan migrate`.
## BI-101 — Lát 1 hoàn thiện BI: tổng giờ dự kiến/cam kết cấp dự án (DEC-045, 2026-12-24)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/BI-101-project-estimated-hours-lat1 · PR: —
- Blocked by: — (Lát 0 PR #263 và FE-069 PR #264 đã merge)
- Nguồn: kế hoạch lớn hoàn thiện BI thật sự trước Chatbot (DEC-045), Lát 1; tám câu hỏi chốt theo mặc định (giờ dự kiến không bắt buộc khi tạo dự án, BI cảnh báo dự án đang chạy chưa đặt).
- Phạm vi: cột `projects.estimated_minutes` nullable + bảng lịch sử `project_estimate_history` (giá trị cũ/mới, lý do, người sửa, thời điểm) qua migration `2026_12_24_100001` MySQL-safe; tạo/sửa dự án nhận `estimated_minutes` + `estimate_change_reason`, xoá về null vẫn ghi lịch sử; `GET /projects/{project}/estimate-history`; block `estimate` dùng chung ở lợi nhuận dự án (Owner tiền + PM giờ, Member bị chặn) và dòng BI lợi nhuận dự án + CSV: giờ dự kiến/đã ghi tính phí/không tính phí/còn lại/phần trăm đã dùng, ngưỡng 80%/100%, tổng estimate task + task thiếu estimate, dự báo nhịp theo tiến độ task và cờ phình phạm vi; thiếu giờ dự kiến báo `not_set` kèm null, không bằng 0, không cảnh báo vượt; chất lượng dữ liệu BI đếm dự án đang chạy chưa đặt giờ dự kiến cấp dự án; giao diện form tạo dự án, block giờ dự kiến trong chi tiết dự án (thanh tiến độ, chip ngưỡng, sửa/xoá kèm lý do, lịch sử), dòng giờ dự kiến trong bảng BI; i18n EN = VI.
- Acceptance Criteria: PHPUnit xanh gồm ví dụ dự kiến 100 giờ/đã ghi 85 giờ, ngưỡng 80/100, dự báo phình phạm vi, thiếu dữ liệu null, lịch sử, quyền PM/Member, BI + chất lượng dữ liệu; tsc + Vitest + build xanh; parity EN = VI; nghiệm thu bằng mắt theo checklist Lát 1, máy nghiệm thu chạy `php artisan migrate`.
## BI-100 — Lát 0 hoàn thiện BI: từ điển chỉ số, thống nhất đã xuất, chống xuất trùng (DEC-045, 2026-12-23)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/BI-100-metric-dictionary-lat0 · PR: #263
- Blocked by: — (FIX-095 PR #262 đã merge)
- Nguồn: kế hoạch lớn hoàn thiện BI thật sự trước Chatbot chốt 2026-12-23, tám câu hỏi theo mặc định, cộng P0 toàn vẹn dữ liệu từ báo cáo đối chiếu nghiệp vụ agency.
- Phạm vi: huỷ hoá đơn đã gửi chưa thanh toán giải phóng giờ/chi hộ về chưa billed kèm migration gỡ dữ liệu đã huỷ cũ (bổ sung nghiệm thu 2026-12-23); `docs/METRIC_DICTIONARY.md` là nguồn định nghĩa dùng chung; doanh thu đã xuất thống nhất sent/paid ở Báo cáo doanh thu/dự án/khách hàng, Dashboard, payload dự án và BI, nháp tách riêng kèm cột `draft` trong CSV; lợi nhuận dự án gắn `profit_complete` và báo giờ/chi hộ chưa liên kết hoá đơn (`unbilled`); hoá đơn tạo tay trả `meta.unbilled_records` và màn hình hoá đơn/lợi nhuận cảnh báo số tiền chưa liên kết để chống xuất trùng; giao diện cột Nháp ở Báo cáo, dòng nháp ở đối chiếu ngân sách, chip Lợi nhuận chưa đầy đủ; i18n EN = VI; migration `2026_12_23_100001` gỡ billed cho hoá đơn đã huỷ cũ, máy nghiệm thu chạy `php artisan migrate`.
- Acceptance Criteria: PHPUnit xanh gồm kịch bản chuẩn 360/220/110 đối chiếu Báo cáo–dự án–khách hàng–CSV; tsc + Vitest xanh; parity EN = VI; nghiệm thu bằng mắt theo checklist Lát 0.
## FE-069 — Ổn định hiển thị khi chuyển trang: skeleton đúng hình hiện ngay, thanh tiến trình, giữ tab BI (DEC-046, 2026-12-23)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: feat/ui-loading-stability · PR: —
- Blocked by: —
- Nguồn: nghiệm thu 2026-12-23 — chuyển trang dữ liệu "nhảy ra" kiểu Flash và UI bị đẩy dù request nhanh; rà soát chuyển trang cùng ngày.
- Phạm vi: `useColdSkeleton` hiện ngay khi tải lạnh/chuyển trang cho 32 trang/section (ngưỡng 200ms chỉ còn tải lại tại chỗ); skeleton dùng chung `SkeletonStatRow`/`SkeletonTableCard`/`SkeletonTabBody`/`SkeletonDetailPage`/`SkeletonListPage`; nâng skeleton Phân tích kinh doanh (3 tab), Bảng điều khiển, Báo cáo doanh thu bỏ khối xám chung; bổ sung skeleton chi tiết khách hàng/lead/hoá đơn/task/nhóm/thành viên và danh sách lead/nhóm/lời mời (giữ dòng cũ khi tải lại); `loading.tsx` Workspace/Portal/Platform Console; thanh tiến trình mảnh + reset cuộn vùng chính (quay lại/tiến giữ vị trí) + `scrollbar-gutter: stable`; tab Phân tích kinh doanh đã tải giữ nguyên trạng thái. Không cache số liệu tiền phía trình duyệt, không migration, không i18n mới.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI không đổi; nghiệm thu bằng mắt chuyển Dashboard ↔ Phân tích kinh doanh ↔ Dự án ↔ chi tiết không thành phần nào đổi vị trí khi dữ liệu về.
## FIX-095 — Refactor sau nghiệm thu tổng: R1–R4, tiền tệ/múi giờ, Portal và các lỗi giao diện (2026-12-22)
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: fix/FIX-095-acceptance-refactor · PR: #262 (merged 2026-12-23)
- Blocked by: —
- Nguồn: nghiệm thu tổng 2026-12-19 → 2026-12-22 và báo cáo nghiệm thu tổng hợp đối chiếu lần hai.
- Phạm vi: (R1) tạo/sửa Lead trùng email trong cùng agency bị chặn 422 `DUPLICATE_LEAD_EMAIL` kể cả lead đã chuyển đổi; (R2) cộng tác viên task mất quyền theo vai trò — đổi trạng thái/checklist/quản lý cộng tác viên/xoá task đều 403, vẫn bình luận và ghi giờ, người phụ trách chính và quản lý dự án của dự án giữ quyền; (R3) trưởng nhóm tự vào danh sách thành viên kèm `is_lead` và badge Trưởng nhóm, migration backfill team cũ, gỡ trưởng nhóm hiện tại bị chặn 422; (R4) gốc chi hộ đã liên kết hoá đơn tách khỏi doanh thu BI-1 và lãi đã xuất/đã thu của màn hình lợi nhuận dự án, nháp không tính vào đã xuất, phụ thu không đếm trùng — số chuẩn nháp 220 giữ lãi 90, xuất và thu đủ lãi 110, hoá đơn gộp 580 cho lợi nhuận BI 110; đổi tiền tệ cơ sở bị khoá 422 `BASE_CURRENCY_LOCKED` ở cả Workspace Settings và Platform khi đã có hoá đơn/chi phí/giờ có snapshot; chuyển Lead không nhân đôi liên hệ chính; dropdown múi giờ chuẩn hoá alias legacy (Asia/Saigon → Asia/Ho_Chi_Minh) và luôn gồm giá trị hiện tại; nút Đăng nhập Portal sau đăng xuất điều hướng được không cần tải lại; dropdown Người phụ trách dự án lấy từ danh bạ nhân sự; nút mắt Hiển thị trên Portal ở danh sách cột mốc/công việc cập nhật lạc quan kèm báo lỗi; số tổng hợp cột mốc/lợi nhuận tự làm mới sau thao tác.
- Acceptance Criteria: PHPUnit toàn bộ xanh; tsc + Vitest xanh; parity EN = VI; nghiệm thu bằng mắt các mục giao diện trên trình duyệt thật; chạy migration backfill khi cập nhật.
## FIX-094 — Ngày đối soát phê duyệt: ngày tạo + ngày duyệt/phản hồi (2026-12-17)
- Assignee: Muse · Level: L1 · Status: DONE
- Branch: fix/FIX-094-approval-dates · PR: #259
- Blocked by: —
- Nguồn: nghiệm thu BI-3b 2026-12-17 — mục đã duyệt không hiện ngày đã duyệt và yêu cầu đang chờ không hiện ngày tạo nên khó đối soát trường hợp phản hồi sau 0 phút.
- Phạm vi: component dùng chung `ApprovalDates` cho danh sách phê duyệt Workspace (chi tiết dự án) và Portal — luôn hiện ngày + giờ tạo, đã phản hồi hiện thêm ngày + giờ duyệt/yêu cầu sửa theo kết quả, theo múi giờ agency, không phụ thuộc có bình luận phản hồi hay không (bỏ ngày trùng trong khối bình luận); drill-down BI-3 hiện ngày + giờ gửi/phản hồi theo múi giờ agency (hạn vẫn là ngày lịch). API đã có sẵn `created_at`/`responded_at`, không migration; 4 khoá i18n `Common.approvalDates` EN = VI.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; i18n scan không khoá treo; nghiệm thu bằng mắt.
## FE-068 — BI-3b frontend: tab Vận hành phê duyệt (DEC-044, 2026-12-17)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fe/FE-068-bi3-frontend · PR: —
- Blocked by: — (BE-042 PR #256 đã merge)
- Nguồn: đặc tả BI-3 đã chốt 2026-12-17 (6 câu theo mặc định + 9 đề xuất bổ sung), contract `docs/BI_CONTRACT.md` mục 7.
- Phạm vi: tab Vận hành phê duyệt trong Phân tích kinh doanh (hiện khi có `portal.approvals.manage` hoặc vai trò Team Member giới hạn dự án nhìn thấy; backend kiểm tra cổng và quyền tiền độc lập); 6 góc nhìn Tổng quan/Theo khách hàng/Theo dự án/Xu hướng/Tồn đọng chờ duyệt/File khoá tải; thẻ trung vị phản hồi là chỉ số chính kèm trung bình phụ và tỷ lệ hoàn thiện cohort cạnh mọi chỉ số phản hồi (thẻ, bảng, xu hướng, drill-down), tỉ lệ duyệt/yêu cầu sửa/đúng hạn theo hạn cuối cùng, số yêu cầu trên cùng đối tượng trước khi được duyệt kèm giới hạn diễn giải + xử lý nội bộ ước tính kèm giới hạn dữ liệu, tồn đọng 5 nhóm chờ không gộp kèm hướng xử lý và cảnh báo chờ trên 14 ngày, file khoá tách đã bật/khoá thật/vẫn tải được với tiền chỉ khi backend gửi (`invoices.view`); bộ lọc khách/dự án, kỳ mặc định 3 tháng + nút quay về 3 tháng gần nhất riêng tab này; drill-down yêu cầu nguồn phân trang phía server, tổng trên toàn bộ tập lọc, mở dự án và biên bản nghiệm thu; CSV 5 bảng cùng query + quyền; dấu hỏi đầu trang thêm 4 chủ đề BI-3 kèm công thức; chất lượng dữ liệu phê duyệt; i18n EN = VI, mobile thẻ, thời lượng dạng ngày/giờ.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; i18n scan không khoá treo; đo mobile không tràn ngang; nghiệm thu máy Ubuntu theo checklist.
## BE-042 — BI-3a backend: Vận hành phê duyệt (DEC-044, 2026-12-17)
- Assignee: Muse (backend lead) · Level: L2 · Status: DONE
- Branch: feat/BE-042-bi3-backend · PR: —
- Blocked by: — (BI-2 FE-066 PR #253 đã merge)
- Nguồn: đặc tả BI-3 đã chốt 2026-12-17 (6 câu theo mặc định + 9 đề xuất bổ sung rà soát với code), contract `docs/BI_CONTRACT.md` mục 7.
- Phạm vi: API `/bi/approvals/summary|clients|projects|trend|pending|locked-files` + drill-down phân trang phía server + CSV cùng query/quyền; cohort theo ngày gửi kèm tỷ lệ hoàn thiện cạnh mọi chỉ số phản hồi, trung vị chính/trung bình phụ, đúng hạn theo hạn cuối cùng (không suy diễn hạn ban đầu), số yêu cầu trên cùng đối tượng trước khi được duyệt kèm giới hạn diễn giải, tồn đọng 5 nhóm chờ không gộp, file khoá tách dữ liệu vận hành/tài chính với quyền độc lập `invoices.view` (loại hẳn khoá tiền khỏi payload/CSV khi thiếu quyền), kỳ mặc định 3 tháng + kỳ trước, chất lượng dữ liệu; migration index-only `ar_agency_created_idx` sau đo EXPLAIN MySQL 30.000 yêu cầu.
- Acceptance Criteria: PHPUnit xanh gồm đối chiếu số tính tay, 7 trường hợp biên mục 12 đặc tả, rò rỉ quyền vận hành/tài chính, khớp tổng–drill-down, múi giờ ngày lịch; nghiệm thu cùng BI-3b.
## FIX-093 — Thanh cuộn bỏ hẳn mũi tên hai đầu kiểu app mobile (2026-12-17)
- Assignee: Muse · Level: L1 · Status: DONE
- Branch: fix/FIX-093-scrollbar-no-arrows · PR: —
- Blocked by: —
- Nguồn: nghiệm thu 2026-12-17 — thanh cuộn FE-067 đã thon nhưng hai mũi tên hai đầu vẫn còn trên trình duyệt.
- Phạm vi: `globals.css` tách hai engine bằng `@supports selector(::-webkit-scrollbar)`; WebKit/Blink chỉ dùng pseudo-element ẩn triệt để mọi biến thể `::-webkit-scrollbar-button`, thuộc tính chuẩn `scrollbar-width`/`scrollbar-color` chỉ áp cho engine không có pseudo-element (Firefox) vì Chrome 121+ thấy thuộc tính chuẩn sẽ tắt toàn bộ rule `::-webkit-scrollbar` và mũi tên native quay lại. Không migration, không i18n.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI không đổi; chụp trình duyệt thật vùng cuộn không còn mũi tên hai đầu.
## FE-067 — Thanh cuộn nhỏ gọn toàn hệ thống (2026-12-16)
- Assignee: Muse · Level: L1 · Status: DONE
- Branch: fe/FE-067-thin-scrollbar · PR: —
- Blocked by: —
- Nguồn: yêu cầu 2026-12-16 — thanh cuộn khi overflow gọn kiểu mobile, không mũi tên hai đầu, áp dụng toàn bộ Workspace + Platform Console + Portal.
- Phạm vi: `globals.css` thanh cuộn mỏng 6px, thumb bo tròn slate, track trong suốt, ẩn nút mũi tên WebKit, Firefox `scrollbar-width: thin`; lớp `.scrollbar-thin` cũ giữ làm alias. Không migration, không i18n.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI không đổi; nghiệm thu bằng mắt.
## FIX-092 — Thanh lọc Giờ công: nhãn ngày đè ô ngày ở desktop nhỏ (2026-12-16)
- Assignee: Muse · Level: L1 · Status: DONE
- Branch: fix/FIX-092-time-filter-layout · PR: —
- Blocked by: —
- Nguồn: nghiệm thu tại nhà 2026-12-16, ảnh thanh lọc trang Giờ công.
- Phạm vi: lưới lọc Giờ công và Bổ sung chi phí giờ chỉ lên 6 cột từ 1536px (2xl) (dưới đó 3 cột hai hàng), nhãn Từ ngày/Đến ngày và ô ngày co giãn `min-w-0` không đè nhau ở 1024–1280px.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; đo trình duyệt thật 1024/1280/1536px không đè, không tràn ngang.
## FE-066 — BI-2b frontend: tab Năng suất & Sức chứa (DEC-044, 2026-12-16)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-066-bi2-frontend · PR: —
- Blocked by: — (BE-041 PR #251 đã merge)
- Nguồn: đặc tả BI-2 đã chốt 2026-12-16 (6 câu theo mặc định), contract `docs/BI_CONTRACT.md` mục 6.
- Phạm vi: tab Năng suất & Sức chứa trong Phân tích kinh doanh theo `workload.view` (sidebar hiện thêm cho vai trò này; Team Member chỉ thấy tab này và dòng của mình); 4 góc nhìn Theo người/Theo nhóm/Xu hướng/Giờ chưa xuất; thẻ tổng giờ đã ghi + delta kỳ trước, tỉ lệ giờ tính phí tách rõ mức dùng sức chứa, cam kết tuần chip trống/bận/quá tải ngưỡng 80/100, giờ chưa xuất + giá trị chỉ khi backend gửi (Owner); bộ lọc kỳ mặc định 3 tháng phía backend, nút quay về 3 tháng gần nhất riêng tab này, lọc nhóm/dự án/khách (lọc dự án/khách ẩn mức dùng sức chứa kèm ghi chú); không xếp hạng, thứ tự tên, dòng ngữ cảnh giờ không tính phí, ghi chú nhóm trùng người không cộng tổng agency; cảnh báo giờ chưa xuất trên 30 ngày + tuổi 0–30/31–60/trên 60, theo dự án mở bản ghi nguồn hoặc mở dự án để xuất hoá đơn; drill-down giờ nguồn + task cam kết tổng khớp; CSV 4 bảng cùng query + quyền; dấu hỏi đầu trang thêm 3 chủ đề BI-2 kèm công thức; chất lượng dữ liệu kỳ; i18n EN = VI, mobile thẻ.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; đo mobile không tràn ngang; Nghiệm thu máy Windows theo checklist.
## BE-041 — BI-2a backend: Năng suất & Sức chứa (DEC-044, 2026-12-16)
- Assignee: Muse (backend lead) · Level: L2 · Status: DONE
- Branch: feat/BE-041-bi2-backend · PR: —
- Blocked by: — (BI-1 FE-065 PR #250 đã merge)
- Nguồn: đặc tả BI-2 chủ dự án chốt cả 6 câu theo mặc định 2026-12-16, contract `docs/BI_CONTRACT.md` mục 6.
- Phạm vi: API `/bi/productivity/people|teams|trend|unbilled` + drill-down giờ/task cam kết + CSV cùng query/quyền; giờ ghi/tính phí/không tính phí, tỉ lệ giờ tính phí tách rõ mức dùng sức chứa kỳ chia theo ngày, giờ cam kết tuần ngưỡng 80/100 (estimate ở người chính, cộng tác viên tính công ghi thật), giờ chưa xuất theo dự án/người/tuổi 0–30/31–60/trên 60 + cảnh báo trên 30 ngày + giá trị Owner-only, nhóm trùng người kèm tổng agency riêng, kỳ mặc định 3 tháng + kỳ trước, chất lượng dữ liệu; quyền `workload.view`, Team Member chỉ dòng mình, Admin/PM giờ không tiền, Sales/Accountant chặn. Không migration.
- Acceptance Criteria: PHPUnit xanh gồm đối chiếu số tính tay, rò rỉ quyền, khớp tổng–drill-down, múi giờ ngày lịch; Chủ dự án nghiệm thu cùng BI-2b.
## FE-065 — BI-1b frontend: Phân tích kinh doanh (DEC-044, 2026-12-16)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-065-bi1-frontend · PR: —
- Blocked by: — (BE-040 PR #249 đã merge)
- Nguồn: đặc tả BI-1 đã chốt 2026-12-16 (6 câu theo mặc định + nhắc hoá đơn nháp tồn đọng), contract `docs/BI_CONTRACT.md`.
- Phạm vi: mục sidebar Phân tích kinh doanh (hiện khi có `projects.profitability.view` hoặc `invoices.view`); trang `/insights` 5 tab — lợi nhuận dự án (kỳ + trọn đời, sắp xếp, delta kỳ trước), lợi nhuận khách hàng (tỷ trọng doanh thu), dòng tiền phát hành/đã thu/nháp + tỷ lệ thu, công nợ tuổi nợ 1–30/31–60/61–90/trên 90, chất lượng dữ liệu; bộ lọc kỳ mặc định 6 tháng phía backend + so sánh kỳ trước; cảnh báo nháp tồn đọng kèm drill-down xử lý; drill-down hoá đơn/thanh toán/giờ/chi phí tổng khớp màn hình; CSV 4 bảng cùng query + quyền; một nút dấu hỏi mở danh sách 4 hướng dẫn BI kèm công thức; phân quyền hiển thị theo backend (tiền lợi nhuận Owner-only, dòng tiền/tuổi nợ `invoices.view`); i18n EN = VI. Gộp sửa tràn UI nút Thêm mục Danh sách kiểm mobile (chủ dự án ghi nhận 2026-12-16): input `min-w-0`, nút `shrink-0 whitespace-nowrap`.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; đo mobile không tràn ngang; Chủ dự án nghiệm thu bằng mắt theo checklist.
## FE-063 — Mở rộng hướng dẫn: giải thích chỉ số card thống kê + hướng dẫn thao tác tính năng chính (chủ dự án 2026-12-16)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-063-help-expansion · PR: —
- Blocked by: — (FE-062 đã merge trong 1.4.0)
- Nguồn: Chủ dự án 2026-12-16 — card thống kê cần dấu hỏi giải thích từng chỉ số (ảnh Lợi nhuận dự án/Đối soát ngân sách), hướng dẫn nên có ở hầu hết nơi thao tác tính năng chính kèm dữ liệu đến từ đâu; bổ sung cùng đợt: tên staff trên card giảm cỡ chữ, tăng weight nhẹ cân email phụ, hồ sơ thành viên thêm ảnh đại diện đồng bộ.
- Phạm vi: 18 chủ đề mới (4 bước/chủ đề, EN = VI): đối soát ngân sách; lợi nhuận dự án gồm chỉ số lãi/lỗ-biên, chi hộ, giờ tính phí/không tính phí/estimate (một nút mở danh sách theo luật card nhiều tính năng); bảng điều khiển, báo cáo, khối lượng công việc; thao tác ghi giờ, đơn giá thành viên, chi phí dự án, chưa xuất hoá đơn, vòng đời hoá đơn, lead, thiết lập dự án, khách hàng/Portal, mời thành viên, cài đặt agency, hoá đơn Portal. Tên staff `text-sm font-semibold` cân email `text-xs` ở danh bạ, thành viên nhóm, khối lượng, sức chứa, đơn giá, bổ sung chi phí, người cộng tác; hồ sơ thành viên hiện avatar đồng bộ cạnh tên/email.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; Chủ dự án nghiệm thu bằng mắt theo checklist.
## BE-039 + FE-064 — Chuyển người phụ trách chính task (chủ dự án 2026-12-16)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: feat/BE-039-task-reassign · PR: —
- Nguồn: Chủ dự án đề xuất bổ sung tính năng chuyển người phụ trách chính task 2026-12-16.
- Hiện trạng trước: backend sửa task đổi được `assignee_id`, báo người mới, gỡ người mới khỏi cộng tác, capacity tự theo người mới; nhưng giao diện không có chỗ chuyển, người cũ không được báo và mất theo dõi, Team Member không tự bàn giao được.
- Phạm vi: chi tiết task thêm mục Chuyển người phụ trách (chọn người mới hoặc để trống, tuỳ chọn giữ người cũ làm cộng tác mặc định bật) theo `can_act` + `tasks.update`; backend `keep_previous_assignee_as_collaborator`, thông báo `task.reassigned` cho người cũ (kèm tên người mới hoặc gỡ gán), Team Member người chính tự bàn giao được; hướng dẫn dấu hỏi cộng tác thêm bước chuyển người; i18n EN = VI.
- Acceptance Criteria: PHPUnit + tsc + Vitest + next build PASS; parity EN = VI; Chủ dự án nghiệm thu bằng mắt.

## FE-062 — Hướng dẫn dấu hỏi trên card tính năng (phương án lai, 2026-12-15)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-062-help-hints · PR: —
- Blocked by: — (PR #244 đã merge; hạng mục riêng trước bản phát hành kế tiếp)
- Nguồn: Chủ dự án chốt phương án lai 2026-12-15 — nút icon dấu hỏi trên card, dialog hướng dẫn từng bước, không ép tour lần đầu, cập nhật dần.
- Phạm vi đợt đầu: component dùng chung `HelpHint` (nút dấu hỏi góc card, dialog giới hạn chiều cao cuộn trong, Tiếp theo/Quay lại/Đóng, thanh tiến độ bước, Esc/backdrop đóng), nội dung namespace i18n `Help` EN = VI, mỗi chủ đề 4 bước thao tác + mục đích. Gắn 8 tính năng khó hiểu nhất: khoá tải file theo thanh toán, phiên bản file, hạn duyệt + nhắc duyệt, bình luận file, biên bản nghiệm thu (Workspace chi tiết dự án mục Cổng khách hàng + Portal trang dự án màu agency guard trắng), bổ sung chi phí giờ hai phương thức đơn giá, sức chứa, người cộng tác task. Test guard chủ đề đủ bước hai ngôn ngữ từ JSON thật.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; Chủ dự án nghiệm thu bằng mắt.

## BE-038 — Người cộng tác task backend (DEC-043)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-038-task-collaborators · PR: —
- Blocked by: — (chủ dự án chốt phương án A 2026-12-15 sau Hướng 2)
- Nguồn: DEC-043 + đánh giá task nhiều người phụ trách.
- Phạm vi: migration `task_collaborators` tenant-scoped (index ngắn `tc_task_user_uq`/`tc_agency_user_idx`, guard chạy lại); thêm/gỡ cộng tác theo quyền hành động DEC-027 (`POST/DELETE /v1/tasks/{task}/collaborators`, permission `tasks.update`) và đồng bộ `collaborator_ids` khi tạo/sửa task; cộng tác nhận thông báo đổi trạng thái/bình luận/nhắc hạn + `task.collaborator_added`, được bình luận và ghi giờ, không đổi trạng thái/checklist/xoá/quản lý cộng tác; capacity giữ nguyên người chính; payload task kèm `collaborators` + `has_avatar`, `can_comment`, `is_collaborator`; lọc `collaborator_id`; giao lại cho cộng tác viên gỡ hàng cộng tác; Team Member cộng tác thấy dự án qua mối cộng tác. Contract `docs/PROJECT_CONTRACT.md` + `docs/WORKFLOW_CONTRACT.md`.
- Acceptance Criteria: PHPUnit full suite PASS gồm test cộng tác mới; máy nghiệm thu chạy migrate.

## FE-061 — Người cộng tác task giao diện (DEC-043)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-061-task-collaborators · PR: —
- Blocked by: — (BE-038 PR #242 + FIX PR #243 đã merge)
- Nguồn: DEC-043 + chủ dự án chốt Avatar Group 2026-12-15.
- Phạm vi: form tạo task chọn người cộng tác (checkbox thành viên dự án, loại người chính), chi tiết task hiển thị người chính + danh sách cộng tác avatar/tên/email, thêm/gỡ theo `can_act` + `tasks.update`, cộng tác được bình luận/ghi giờ theo `can_comment`/`is_collaborator`; bảng task + thẻ mobile Avatar Group tối đa 3 avatar gồm người phụ trách chính trước, còn lại `+số người còn lại trong đội thực hiện task`, tooltip tên; thông báo `task.collaborator_added` nội dung rõ + bấm tới chi tiết task; BFF cộng tác; parity i18n EN = VI.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; Chủ dự án nghiệm thu bằng mắt.

## FIX-091 — Nghiệm thu tổng hợp Hướng 2: nhãn agency đã xoá + ẩn file khách tải + mô tả khoá tải + avatar trao đổi
- Assignee: Muse · Level: L1 · Status: DONE
- Branch: fix/FIX-091-platform-deleted-label-portal-hidden-file · PR: —
- Nguồn: Chủ dự án nghiệm thu tổng hợp Hướng 2, 2026-12-15 (kèm ảnh).
- Phạm vi: danh sách agency Platform hiện cả agency soft-deleted kèm chip Đã xoá (xếp cuối, không bấm vào chi tiết), danh sách người dùng thêm chip Agency đã xoá từ `deleted_agency_memberships_count`; `client_visible` là cổng hiển thị Portal duy nhất — staff ẩn file khách tải thì khách không thấy/tải/bình luận được nữa ở mọi nơi; dòng mô tả khoá tải khi không có hoá đơn nợ ghi rõ khách vẫn tải được, hoá đơn phát hành sau đóng khoá (hai phía, EN = VI); tab Trao đổi Workspace hiện avatar hồ sơ thật (đọc `author.id` thay `author_id` không tồn tại trong payload).
- Acceptance Criteria: PHPUnit hồi quy PASS; tsc/Vitest/build PASS; parity EN = VI; Chủ dự án kiểm lại bằng mắt.

## FIX-090 — Platform: membership thuộc agency đã xoá không tính đang hoạt động
- Assignee: Muse · Level: L1 · Status: DONE
- Branch: fix/FIX-090-platform-deleted-agency-status · PR: —
- Nguồn: Chủ dự án phát hiện 2026-12-15 — danh sách người dùng Platform hiện membership của agency đã xoá (soft delete) là đang hoạt động, vào chi tiết mới thấy agency đã xoá.
- Phạm vi: `active_memberships_count` danh sách người dùng và chỉ số `staff/client_memberships_active` tổng quan loại membership thuộc agency soft-deleted (tổng vẫn khớp danh sách chi tiết, nơi agency đã xoá được gắn nhãn); chip trạng thái membership ở chi tiết không còn hiện đang hoạt động khi agency đã xoá. Kèm sidebar Platform tách nhóm: Quản lý (Tổng quan/Agency/Người dùng/Tài khoản nền tảng/Nhật ký) và Cá nhân (Tài khoản của tôi) sát thẻ người dùng, giữ phân quyền theo vai trò.
- Acceptance Criteria: PHPUnit hồi quy PASS; tsc/Vitest PASS; Chủ dự án kiểm lại bằng mắt.

## BE-033 — AP-1 backend: phiên bản file dự án (DEC-042)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-033-file-versions · PR: —
- Blocked by: — (chủ dự án duyệt đề xuất phạm vi Hướng 2 + 5 câu hỏi theo mặc định 2026-12-14)
- Nguồn: DEC-042 + đề xuất phạm vi Hướng 2 lát AP-1.
- Phạm vi: migration `project_files` thêm `version_group_id` + `version_number` (index ngắn `pf_group_version_idx`), file cũ thành phiên bản 1 của chính nó; bản hiện hành suy ra từ số phiên bản lớn nhất còn tồn tại, xoá bản mới nhất thì bản trước hiện lại, số phiên bản không tái sử dụng; danh sách file hai phía chỉ hiện bản hiện hành (Portal: bản hiện hành trong phần khách được thấy, bản mới bị ẩn không che bản cũ); API lịch sử phiên bản + tải phiên bản mới hai phía (staff cần `portal.files.manage`, khách chỉ thêm phiên bản cho file phía mình tải); tải phiên bản cũ theo quyền/hiển thị như hiện tại; yêu cầu duyệt gắn đúng phiên bản qua `file_id`, payload duyệt thêm `file_version_number`; payload file thêm `version_group_id`/`version_number`/`is_current_version`.
- Acceptance Criteria: PHPUnit full suite PASS gồm test phiên bản mới; migration kiểm chứng MySQL thật; byte-check đạt chuẩn; máy nghiệm thu chạy migrate.

## FE-054 — AP-1 frontend: chip phiên bản + lịch sử phiên bản + tải bản mới (DEC-042)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-054-file-versions · PR: —
- Blocked by: BE-033 merge
- Nguồn: DEC-042 lát AP-1.
- Phạm vi dự kiến: hàng file hiện chip phiên bản, dialog lịch sử phiên bản, tải bản mới từ kebab, Portal thấy bản mới nhất kèm nhãn; parity i18n EN = VI.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; Chủ dự án nghiệm thu bằng mắt.

## BE-034 — AP-2 backend: hạn duyệt + nhắc duyệt (DEC-042)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-034-approval-due-reminders · PR: —
- Blocked by: — (AP-1 đã đóng)
- Nguồn: DEC-042 lát AP-2 (DEC-039 mục 3).
- Phạm vi dự kiến: `approval_requests.due_date` nullable, quá hạn suy ra lúc đọc, job nhắc email khách trước hạn 1 ngày + khi quá hạn tối đa 2 lần/yêu cầu, thông báo nội bộ người tạo, chống nhắc trùng.
- Acceptance Criteria: PHPUnit full suite PASS; máy nghiệm thu chạy migrate.

## FE-055 — AP-2 frontend: đặt hạn duyệt + chip còn hạn/quá hạn (DEC-042)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-055-approval-due-reminders · PR: —
- Blocked by: — (BE-034 đã merge PR #232)
- Nguồn: DEC-042 lát AP-2.
- Phạm vi dự kiến: đặt hạn khi tạo yêu cầu duyệt, chip hạn hai phía, thẻ Chờ bạn duyệt sắp theo hạn; parity i18n EN = VI.
- Acceptance Criteria: tsc + Vitest + next build PASS; Chủ dự án nghiệm thu bằng mắt.

## BE-035 — AP-3 backend: bình luận trên file/phiên bản (DEC-042)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-035-file-comments · PR: —
- Blocked by: — (AP-2 đã đóng, PR #233 merge)
- Nguồn: DEC-042 lát AP-3.
- Phạm vi: migration `portal_comments.file_id` nullable (index ngắn `pc_file_created_idx`, guard chạy lại; null = luồng dự án như cũ); API bình luận theo phiên bản file cụ thể hai phía (staff `projects.view` + project visible, khách chỉ file nhìn thấy, file ẩn 404); sửa chỉ tác giả, xoá tác giả hoặc Owner/Admin phía staff, khách chỉ xoá của mình; khách bình luận thông báo nội bộ `portal.comment` kèm file/phiên bản cho PM + thành viên dự án, staff bình luận trên bản khách thấy gửi email song ngữ cho tài khoản Portal đang hoạt động (lỗi gửi không chặn), bản ẩn không email; lịch sử hợp nhất ghi nhận kèm file/phiên bản, phía khách lọc bình luận trên bản ẩn; payload file thêm `comments_count`; tab trao đổi dự án giữ ẩn, annotation ngoài phạm vi.
- Acceptance Criteria: PHPUnit full suite PASS; máy nghiệm thu chạy migrate.

## FE-056 — AP-3 frontend: panel bình luận trong xem trước file (DEC-042)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-056-file-comments · PR: —
- Blocked by: — (BE-035 đã merge PR #234)
- Nguồn: DEC-042 lát AP-3.
- Phạm vi dự kiến: panel bình luận gắn file/phiên bản, đếm bình luận trên hàng file; parity i18n EN = VI.
- Acceptance Criteria: tsc + Vitest + next build PASS; Chủ dự án nghiệm thu bằng mắt.

## BE-036 — AP-4 backend: khoá tải file bàn giao theo thanh toán (DEC-042)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-036-download-lock · PR: —
- Blocked by: — (AP-3 đã đóng, PR #235 merge)
- Nguồn: DEC-042 lát AP-4, chủ dự án chốt khoá từng file, mở khi hoá đơn dự án thanh toán đủ, mở tay kèm audit.
- Phạm vi: migration `project_files.download_locked` mặc định tắt (guard chạy lại); bật/tắt khoá cả nhóm phiên bản qua PATCH file hiện có sau `portal.files.manage`, bản mới thừa hưởng khoá; khoá hiệu lực suy ra lúc đọc — chỉ chặn tải phía Portal khi dự án còn hoá đơn đã gửi còn dư nợ (thanh toán một phần vẫn khoá; nháp/đã huỷ không tính; dự án không hoá đơn còn nợ thì file vẫn tải được, hoá đơn mới phát hành sau sẽ đóng khoá lại); tải bị chặn trả 403 `FILE_DOWNLOAD_LOCKED` kèm hoá đơn còn nợ; mở tay khi còn nợ ghi workspace audit `project_file.download_unlocked` (bật khoá cũng audit); payload file hai phía thêm `download_locked` + `download_lock {armed, effective_locked, reason, outstanding_invoices}`; lịch sử hợp nhất ghi sự kiện khoá/mở khoá hai phía; file khách tải lên không bị khoá, staff tải không bị chặn; contract §14.
- Acceptance Criteria: PHPUnit full suite PASS; máy nghiệm thu chạy migrate.

## FE-057 — AP-4 frontend: đặt/gỡ khoá tải + Portal thấy lý do khoá (DEC-042)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-057-download-lock · PR: —
- Blocked by: — (BE-036 đã merge PR #236)
- Nguồn: DEC-042 lát AP-4.
- Phạm vi: Workspace kebab file bật/tắt khoá tải kèm xác nhận nêu hậu quả (mở tay khi còn nợ ghi audit), chip trạng thái khoá + dòng lý do kèm hoá đơn còn nợ; Portal chip khoá màu agency + guard trắng, khối giải thích hoá đơn còn nợ kèm lối xem hoá đơn, mục tải trong kebab và nút tải từng phiên bản vô hiệu khi bị khoá; lịch sử hai phía sự kiện khoá/mở khoá (mở tay ghi rõ); parity i18n EN = VI.
- Acceptance Criteria: tsc + Vitest + next build PASS; Chủ dự án nghiệm thu bằng mắt.

## BE-037 — AP-5 backend: biên bản nghiệm thu PDF (DEC-042)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-037-acceptance-record-pdf · PR: —
- Blocked by: — (AP-4 đã đóng, PR #237 merge)
- Nguồn: DEC-042 lát AP-5, chủ dự án chốt một yêu cầu duyệt = một biên bản PDF.
- Phạm vi: endpoint tải biên bản hai phía (`GET /v1/projects/{project}/approvals/{approvalId}/record.pdf` sau `projects.view` + project visible, Portal song sinh ghim dự án của khách) cho yêu cầu đã phản hồi (chấp thuận/yêu cầu chỉnh sửa; đang chờ → 422 `APPROVAL_NOT_RESPONDED` bản địa hoá); PDF sinh lúc tải bằng dompdf dùng chung một builder như hoá đơn, không lưu trữ, không migration, không chữ ký điện tử; nội dung gồm agency + logo/brand (guard màu trắng phía server), dự án, khách hàng, nội dung duyệt, file + phiên bản gắn kèm hoặc mốc công việc, người gửi/thời gian gửi, hạn duyệt nếu có, kết quả, người phản hồi/thời gian, bình luận phản hồi; song ngữ theo locale người tải, mốc thời gian theo múi giờ agency; contract §15.
- Acceptance Criteria: PHPUnit full suite PASS.

## FE-060 — Bảng task chỉ hiển thị avatar người phụ trách (chủ dự án 2026-12-15)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L1 · Status: DONE
- Branch: feat/FE-060-task-table-avatar-only · PR: —
- Nguồn: Chủ dự án yêu cầu bảng task gọn hơn; đánh giá task nhiều người phụ trách tại tài liệu riêng, chưa triển khai.
- Phạm vi: cột người phụ trách bảng task desktop và thẻ mobile chỉ hiện avatar (tooltip/aria-label giữ tên để tra cứu), cột thu hẹp nhường chỗ cho tiêu đề; chi tiết task hiện đầy đủ avatar + tên.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity EN = VI; Chủ dự án nghiệm thu bằng mắt.

## FE-059 — Xoá phiên bản file + đồng bộ avatar membership (chủ dự án 2026-12-15)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: feat/FE-059-avatar-sync-version-delete · PR: —
- Nguồn: Chủ dự án yêu cầu bổ sung khi nghiệm thu AP-1.
- Phạm vi: dialog lịch sử phiên bản xoá từng phiên bản (kể cả bản hiện hành lỡ upload nhầm, xác nhận hai bước, bản trước hiện lại, số không tái sử dụng; phiên bản gắn yêu cầu duyệt bị chặn 422 FILE_VERSION_IN_APPROVAL bản địa hoá); avatar membership đồng bộ khắp Workspace/Portal/Platform qua endpoint stream cùng agency + Avatar userId (404 giữ chữ cái); viền avatar Portal header/dropdown/drawer thống nhất xám nhẹ.
- Acceptance Criteria: PHPUnit + tsc + Vitest + next build PASS; parity EN = VI; Chủ dự án nghiệm thu bằng mắt.

## FE-058 — AP-5 frontend: nút tải biên bản nghiệm thu (DEC-042)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-058-acceptance-record · PR: —
- Blocked by: — (BE-037 đã merge PR #239)
- Nguồn: DEC-042 lát AP-5.
- Phạm vi: nút tải biên bản PDF ở yêu cầu duyệt đã phản hồi (chấp thuận/yêu cầu chỉnh sửa) cả Workspace lẫn Portal, đang chờ duyệt không hiện; BFF stream PDF hai phía giữ tên file bản địa hoá, lỗi bản địa hoá tại chỗ không mã thô; Portal màu agency + guard trắng, Workspace tím; parity i18n EN = VI.
- Acceptance Criteria: tsc + Vitest + next build PASS; Chủ dự án nghiệm thu bằng mắt.


## FIX-088 — Phân quyền Nhóm cho Accountant + trưởng nhóm hiện id thô sau khi lưu
- Assignee: Muse (chủ dự án uỷ quyền) · Level: L1 · Status: DONE
- Branch: fix/FIX-088-team-permissions-leader-display · PR: —
- Blocked by: —
- Nguồn: Chủ dự án rà giao diện 2026-12-14: Accountant vào chi tiết Team thấy thao tác Lưu/Xoá/Thêm/Gỡ thành viên; Owner sửa Team xong ô Trưởng nhóm hiện số thô "559" và mục Thành viên báo "Chưa có thành viên".
- Thiết kế gốc (DEC-017 điểm 10): Sales/Accountant chỉ tra cứu danh bạ — `teams.view`/`users.view`, không có `teams.create/update/delete/members.manage` (PM tạo/sửa/gán thành viên nhưng không xoá; Admin/Owner toàn quyền). Backend chặn đúng bằng permission middleware; giao diện chi tiết đã gate theo `session.user.permissions`. Đợt này không đổi quyền, chỉ sửa hiển thị + chốt bằng test hồi quy Accountant chỉ đọc.
- Nguyên nhân lỗi hiển thị: `PATCH /teams/{id}` trả TeamResource không nạp quan hệ `members` nên trang chi tiết thay state bằng response thiếu members → danh sách trống; options Trưởng nhóm chỉ lấy từ members hiện tại trong khi trưởng nhóm không bắt buộc là thành viên (DEC-017) → Select không có option khớp và hiện id thô.
- Phạm vi: backend nạp `lead` + `members` ở create/update; giao diện options Trưởng nhóm từ danh bạ nhân viên + luôn kèm trưởng nhóm hiện tại, giữ members nếu response thiếu, vai không có `teams.update` thấy mục Thông tin nhóm chỉ đọc thay vì trống; 1 key i18n mới EN/VI.
- Acceptance Criteria: PHPUnit full suite PASS gồm test Accountant chỉ đọc (mọi ghi 403) + update trả đủ members/lead; tsc + Vitest + next build PASS; parity EN = VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt hai tài khoản Accountant/Owner.
## FE-051 — RC-5b frontend: giao diện Bổ sung chi phí giờ (Backfill Time Entry Costs)
- Assignee: Muse (chủ dự án uỷ quyền) · Level: L2 · Status: DONE
- Branch: fe/FE-051-backfill-time-entry-costs · PR: —
- Blocked by: — (BE-032 đã merge PR #223; Chủ dự án phê duyệt Implementation Plan Backfill 2026-12-14, 6 câu hỏi theo mặc định: chỉ Owner, lý do tuỳ chọn, seed lịch sử ngày migration, billable tuỳ chọn mặc định tắt, batch tối đa 500, tên tiếng Việt)
- Nguồn: spec Backfill Time Entry Costs chủ dự án gửi 2026-12-14 + Implementation Plan đã duyệt + contract `docs/TIME_CONTRACT.md` §10.
- Phạm vi: tab **Bổ sung chi phí giờ** trong Giờ công, chỉ hiện với quyền `time.backfill` (Owner), URL trực tiếp vẫn 403 bản địa hoá; danh sách bản ghi thiếu snapshot lọc thành viên/dự án/task/khoảng ngày/trạng thái snapshot, phân trang chuẩn, chọn nhiều bản ghi qua các trang, lý do thiếu bản địa hoá, thẻ thống kê có icon (bản ghi/tổng thời lượng/đã chọn); chọn phương thức Đơn giá hiện tại/Đơn giá hiệu lực lịch sử + điền luôn billable tuỳ chọn mặc định tắt + lý do tuỳ chọn, cảnh báo vượt trần 500; dialog xem trước giới hạn chiều cao cuộn trong — từng bản ghi thành viên/dự án/task/ngày làm việc/thời lượng/đơn giá áp dụng/nguồn đơn giá/chi phí dự kiến, cảnh báo đơn giá hiện tại khác lịch sử, bản ghi không đủ điều kiện nêu lý do bản địa hoá và bị bỏ qua, tổng đủ điều kiện/thời lượng/chi phí; xác nhận mới thực thi; dialog kết quả thành công/thất bại từng bản ghi kèm lý do, tổng chi phí đã bổ sung, bản ghi thất bại giữ chọn để thử lại, danh sách thiếu tải lại sau thực thi; BFF `app/api/time/backfill` + `missing` + `preview` qua proxy chuẩn, lib kiểu/hàm/test; i18n parity EN = VI, lỗi không mã thô.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; dangling scan sạch namespace Time; byte-check đạt chuẩn; Chủ dự án nghiệm thu RC-5 bằng mắt (lọc/chọn, hai phương thức, xem trước, kết quả từng bản ghi, lợi nhuận cập nhật, khổ điện thoại).

## FIX-087 — Thanh cuộn dọc thừa ở thanh tab chi tiết dự án Portal
- Assignee: Muse (chủ dự án uỷ quyền ngoại lệ) · Level: L1 · Status: DONE
- Branch: fix/FIX-087-portal-tab-scrollbar · PR: —
- Blocked by: —
- Nguồn: Chủ dự án chụp màn hình ngày 2026-12-12 thấy thanh cuộn dọc thừa ở đầu phải thanh tab (Tổng quan/Sản phẩm bàn giao/Phê duyệt/File/Lịch sử) tại `/vi/portal/projects/[id]`. Nguyên nhân: thanh tab chỉ khai `overflow-x-auto`, theo CSS trục còn lại `visible` bị tính thành `auto` nên thanh cuộn dọc hiện khi nội dung cao hơn khung một chút.
- Phạm vi: thêm `overflow-y-hidden` cho thanh tab Portal (đúng mẫu thanh tab Team đã có sẵn), giữ cuộn ngang trên mobile khi tab dài. Rà soát toàn bộ `overflow-x` trong `apps/web/src`: thanh tab Team vốn đúng, hai vùng bảng Platform Console không phải thanh tab nên không đổi. Không đổi hành vi/i18n/thiết kế FE-038.
- Acceptance Criteria: tsc + Vitest + next build PASS; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt thanh tab không còn thanh cuộn dọc, mobile vẫn cuộn ngang được.
## BE-028 — RC-1 backend: nền giờ công nhập tay + estimate trên task (DEC-041)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-028-time-entries-foundation · PR: —
- Blocked by: — (DEC-041 đã chốt; lát đầu Hướng 1)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.1/2.2/5. Chủ dự án chốt ghi giờ nhập tay trước, timer ngoài phạm vi đợt này.
- Phạm vi: migration `tasks.estimated_minutes` (nullable) + bảng `time_entries` tenant scope DEC-018 (membership, project, task nullable, bắt đầu/kết thúc, thời lượng phút, billable, ghi chú, nguồn `manual`, dấu vết sửa tay người sửa/thời điểm/giá trị gốc, `invoice_item_id` nullable cho dấu đã billed ở RC-4; cột snapshot đơn giá để RC-2 dùng). API ghi/sửa/xoá giờ của chính mình, sửa giờ người khác thuộc Owner/Admin/Project Manager và vẫn để dấu vết; xem giờ scope mình/toàn đội theo role như workload (`time.view`); bản ghi đã billed khoá sửa/xoá. Giờ non-billable gắn dự án thật kèm cờ `billable=false`. Không timer, không đơn giá, không capacity ở lát này.
- Acceptance Criteria: PHPUnit full suite PASS gồm test mới (ghi/sửa/xoá giờ + dấu vết sửa, scope xem mình/toàn đội, estimate trên task, tenant isolation, bản ghi đã billed bị khoá); byte-check đạt chuẩn; máy nghiệm thu chạy migrate.

## FE-047 — RC-1 frontend: ghi giờ nhập tay + estimate vs actual (DEC-041)
- Assignee: Muse (chủ dự án uỷ quyền, OpenCode hết quota) · Level: L2 · Status: DONE
- Branch: fe/FE-047-manual-time-entries · PR: —
- Blocked by: BE-028 đã merge (PR #214)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.1/2.2.
- Phạm vi dự kiến: form ghi giờ nhập tay (task/dự án, khoảng thời gian, billable, ghi chú), danh sách giờ của mình và toàn đội theo quyền, sửa/xoá kèm hiển thị dấu vết, ô estimate giờ khi tạo/sửa task và hiển thị estimate vs giờ thực tế ở chi tiết/danh sách task; parity i18n EN = VI; nút trong card theo luật chủ dự án 2026-12-11. Không giao diện timer ở đợt này.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt (ghi giờ một ngày làm việc thật, sửa tay thấy dấu vết).

## BE-029 — RC-2 backend: đơn giá membership + snapshot vào bản ghi giờ + capacity tuần (DEC-041)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-029-member-rates-capacity · PR: —
- Blocked by: RC-1 đã merge (BE-028/FE-047)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.3/2.4/5. Chủ dự án chốt cost rate tạm giữ riêng Owner.
- Phạm vi: migration `memberships` thêm `cost_rate`, `billable_rate`, `weekly_capacity_minutes` (mặc định 2400); quyền `time.rates.view`/`time.rates.manage` chỉ Owner ở đợt này (Admin/Accountant chưa thấy, không serialize đơn giá cho role khác); snapshot cost/billable rate vào `time_entries` tại thời điểm ghi giờ, đổi rate không đổi số cũ, giờ ghi trước khi đặt rate thiếu snapshot phải lộ rõ thay vì tính 0 âm thầm; API capacity tuần theo người (sức chứa, giờ đã ghi trong tuần, estimate còn lại của task mở, trạng thái rảnh/vừa/quá tải) theo múi giờ agency, nâng từ workload-lite.
- Acceptance Criteria: PHPUnit full suite PASS gồm test mới (quyền xem/sửa đơn giá chỉ Owner, snapshot đứng yên khi đổi rate, capacity tính đúng theo tuần múi giờ agency); byte-check đạt chuẩn; máy nghiệm thu chạy migrate.

## FE-048 — RC-2 frontend: quản lý đơn giá + màn hình capacity tuần (DEC-041)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-048-member-rates-capacity · PR: —
- Blocked by: BE-029 đã merge (PR #216)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.3/2.4.
- Phạm vi dự kiến: màn hình đơn giá + sức chứa tuần theo membership chỉ hiện với Owner, màn hình capacity tuần theo người (sức chứa/giờ đã ghi/estimate còn lại/trạng thái quá tải); parity i18n EN = VI; nút trong card theo luật chủ dự án 2026-12-11.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt (đặt rate, đổi rate không đổi số cũ, capacity thấy ai quá tải).

## BE-030 — RC-3 backend: chi phí dự án hai loại + lợi nhuận dự án (DEC-041)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-030-project-expenses-profitability · PR: —
- Blocked by: — (RC-2 BE-029 đã merge; FE-048 PR #217 chủ dự án chốt đóng RC-2, chip Quá tải nghiệm thu đợt sau)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.5/2.6/5.
- Phạm vi: migration bảng `project_expenses` tenant scope (dự án, loại `pass_through`/`internal`, hạng mục cố định, mô tả, số tiền + tiền tệ gốc + số quy đổi nhập tay theo tiền tệ cơ sở, `markup_percent` tuỳ chọn từng khoản mặc định 0, ngày chi, người ghi, chứng từ riêng tư không serialize đường dẫn thô, `invoice_item_id` nullable cho dấu đã billed ở RC-4, soft delete); quyền `expenses.view`/`expenses.manage` (Owner/Admin/Project Manager/Accountant); API lợi nhuận dự án cổng `projects.profitability.view` chỉ Owner (chứa chi phí tiền) — ngân sách/đã xuất hoá đơn/đã thu, chi phí giờ từ snapshot, chi nội bộ, lãi/lỗ tạm tính hai góc, chi hộ đã chi/đã billed/chưa billed tách riêng, giờ theo người/task, estimate vs actual; Project Manager chỉ nhận phần giờ/estimate, không chi phí tiền.
- Acceptance Criteria: PHPUnit full suite PASS gồm test mới (chi phí hai loại + chứng từ riêng tư, lợi nhuận khớp tính tay, PM không thấy chi phí tiền, tenant isolation); byte-check đạt chuẩn; máy nghiệm thu chạy migrate.

## FE-049 — RC-3 frontend: chi phí dự án + màn hình lợi nhuận dự án (DEC-041)
- Assignee: Muse (chủ dự án uỷ quyền làm FE) · Level: L2 · Status: DONE
- Branch: fe/FE-049-project-expenses-profitability · PR: —
- Blocked by: BE-030 đã merge (PR #218)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.5/2.6.
- Phạm vi dự kiến: ghi/sửa/xoá chi phí dự án hai loại kèm đính kèm chứng từ, màn hình lợi nhuận dự án cho Owner (ngân sách/đã xuất/đã thu, chi phí giờ + chi nội bộ, lãi/lỗ, chi hộ tách riêng, cảnh báo tỷ lệ chi phí trên ngân sách), PM thấy bản chỉ giờ/estimate; parity i18n EN = VI; nút trong card theo luật chủ dự án 2026-12-11.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt (ghi chi hộ/chi nội bộ, lợi nhuận khớp tính tay).

## BE-031 — RC-4 backend: Time-to-Billing sinh hoá đơn nháp từ giờ + chi hộ (DEC-041)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-031-time-to-billing · PR: —
- Blocked by: — (RC-3 BE-030/FE-049 đã merge PR #218/#219)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.7/5.
- Phạm vi: từ dự án chọn bản ghi giờ billable chưa billed + chi hộ chưa billed sinh hoá đơn nháp theo luồng Finance hiện có (quyền `invoices.create` dùng lại): giờ gom theo người/đơn giá thành dòng hoá đơn quantity = số giờ đúng phút thực tế, unit_price = billable rate snapshot; chi hộ mỗi khoản một dòng riêng ghi rõ chi hộ, áp `markup_percent` của khoản nếu có, số tiền theo tiền tệ cơ sở; đánh dấu đã billed gắn `invoice_item_id` chống billed trùng; xoá/huỷ hoá đơn nháp thả bản ghi (`nullOnDelete`), hoá đơn đã gửi khoá cứng theo luồng huỷ hiện có.
- Acceptance Criteria: PHPUnit full suite PASS gồm test mới (sinh hoá đơn từ giờ + chi hộ khớp tính tay, không billed trùng, xoá nháp thả bản ghi, markup áp đúng); byte-check đạt chuẩn.

## FE-053 — Bổ sung giao diện Portal + ảnh hồ sơ Workspace/Platform (chủ dự án 2026-12-14)
- Assignee: Muse (chủ dự án uỷ quyền) · Level: L2 · Status: DONE
- Branch: feat/FE-053-portal-refinements-avatar · PR: —
- Blocked by: — (FE-052 đã merge PR #222; FE-051 dành cho Backfill)
- Nguồn: Chủ dự án bổ sung 2026-12-14 sau nghiệm thu FE-052, bố cục giữ nguyên; Chủ dự án sắp demo giao diện cho cấp trên.
- Phạm vi: hoá đơn Portal đổi màu theo agency như phần còn lại (bỏ ngoại lệ emerald); nút chuyển ngữ lớn bằng avatar, avatar viền nhẹ màu agency, dropdown avatar hiện avatar cạnh tên + email (chưa có ảnh: chữ cái đầu kèm viền); khối logo + tên agency thêm dòng chữ nhỏ xám "Agency phụ trách"; chốt chặn tương phản brand trắng/gần trắng (FE-044) bằng `--brand-on`/`--brand-ink` suy ra theo WCAG; ảnh hồ sơ bổ sung cho Workspace (trang Hồ sơ + sidebar) và Platform Console (trang Tài khoản + sidebar, migration `platform_users.avatar_path`), tái sử dụng store/endpoint mẫu FE-052; parity i18n EN = VI.
- Acceptance Criteria: PHPUnit + tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt gồm brand trắng. Máy nghiệm thu chạy `php artisan migrate`.

## FE-052 — Đồng bộ giao diện Portal với Workspace/Platform + ảnh hồ sơ (chủ dự án 2026-12-14)
- Assignee: Muse (chủ dự án uỷ quyền) · Level: L2 · Status: DONE
- Branch: feat/FE-052-portal-ui-sync · PR: —
- Blocked by: — (FE-051 dành cho Backfill Time Entry Costs)
- Nguồn: Chủ dự án yêu cầu 2026-12-14, bố cục giữ nguyên.
- Phạm vi: card Portal theo ngôn ngữ §17 Workspace/Platform (trắng, không viền, bo 16px, bóng mềm, nền slate-50; bỏ viền card Chờ bạn duyệt, chỉ nền cam nhạt nhận biết); màu giao diện theo màu agency (`--brand`/`--brand-hover`/`--brand-tint`) ở mọi phần có màu thương hiệu, ngoại lệ phần hoá đơn giữ xanh emerald cũ, màu ngữ nghĩa trạng thái/nguy hiểm giữ nguyên; header chuyển ngôn ngữ theo phong cách Workspace (nút cờ tròn); bổ sung ảnh hồ sơ người dùng trọn vẹn phía Portal — migration `users.avatar_path`, endpoint upload/xoá/stream ảnh của chính danh tính theo mẫu logo agency, trang Tài khoản tải/đổi/xoá ảnh, header/menu/drawer hiển thị ảnh; parity i18n EN = VI.
- Acceptance Criteria: PHPUnit + tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt (card, màu agency, hoá đơn vẫn xanh, nút cờ, ảnh hồ sơ). Máy nghiệm thu chạy `php artisan migrate`.

## BE-032 — RC-5a backend: Backfill Time Entry Costs (lịch sử đơn giá + audit Workspace + engine backfill)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-032-backfill-time-entry-costs · PR: —
- Blocked by: — (Hướng 1 RC-1→RC-4 đã khép; Chủ dự án phê duyệt Implementation Plan Backfill 2026-12-14, 6 câu hỏi theo mặc định đề xuất: chỉ Owner backfill, lý do tuỳ chọn, seed lịch sử hiệu lực từ ngày migration, billable tuỳ chọn mặc định tắt, batch tối đa 500, tên tiếng Việt)
- Nguồn: spec Backfill Time Entry Costs chủ dự án gửi 2026-12-14 + Implementation Plan đã duyệt.
- Phạm vi: migration bảng `membership_rate_history` (effective_from/to, seed từ đơn giá hiện có hiệu lực ngày migration) + `workspace_audit_logs` tenant scope theo mẫu PlatformAudit; sửa đơn giá ghi lịch sử cùng transaction (đóng giai đoạn mở, mở giai đoạn mới, chống chồng lấn 422 `BACKFILL_RATE_OVERLAP`, nhận `effective_from` tuỳ chọn); quyền `time.backfill` chỉ Owner; API `GET /v1/time/backfill/missing` (lọc thành viên/dự án/task/khoảng ngày/trạng thái snapshot, lý do thiếu), `POST /v1/time/backfill/preview` + `POST /v1/time/backfill` (Current/Historical, nguồn đơn giá, chi phí dự kiến, bản ghi không đủ điều kiện nêu lý do máy đọc được, batch tối đa 500); execute khoá hàng + kiểm tra lại + cập nhật có điều kiện `whereNull` không ghi đè, kết quả từng bản ghi thành công/thất bại, retry an toàn, audit một dòng mỗi bản ghi thành công cùng transaction kèm batch_id/phương thức/lý do tuỳ chọn, billable tuỳ chọn mặc định tắt; lợi nhuận tính lúc đọc tự cập nhật, không chạm Time-to-Billing.
- Acceptance Criteria: PHPUnit full suite PASS gồm test đủ 12 ca spec mục 7; byte-check đạt chuẩn; máy nghiệm thu chạy migrate.

## FE-050 — RC-4 frontend: chọn giờ/chi hộ chưa billed sinh hoá đơn nháp (DEC-041)
- Assignee: Muse (chủ dự án uỷ quyền ngoại lệ) · Level: L2 · Status: DONE
- Branch: fe/FE-050-time-to-billing · PR: —
- Blocked by: — (BE-031 đã merge PR #220)
- Nguồn: DEC-041 + đề xuất phạm vi Hướng 1 mục 2.7.
- Phạm vi dự kiến: từ dự án, danh sách giờ billable + chi hộ chưa billed có chọn lựa, xem trước tổng tiền, sinh hoá đơn nháp rồi mở hoá đơn theo luồng Finance hiện có; parity i18n EN = VI; nút trong card theo luật chủ dự án 2026-12-11.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt (sinh hoá đơn từ giờ thật, xoá nháp thả bản ghi, không billed trùng).

## FIX-086 — Nút trong card vừa nội dung trên desktop (luật nút chủ dự án 2026-12-11)
- Assignee: Muse (chủ dự án uỷ quyền ngoại lệ) · Level: L2 · Status: DONE
- Branch: fix/FIX-086-card-buttons-desktop · PR: —
- Blocked by: — (Platform Console SA-0 đến SA-4 đã đóng; Chủ dự án chốt sửa trước khi đóng gói bản phát hành 1.3.0)
- Nguồn: Chủ dự án chụp màn hình ngày 2026-12-12 xác nhận nút Đổi mật khẩu ở `/vi/platform/account` và nút Lưu thay đổi ở `/vi/settings` vẫn full width trên desktop sau khi pull main và build lại; rà soát nút trong card ngày 2026-12-11 kết luận đúng 3 vi phạm, nguyên nhân là kéo giãn ngầm của flex-col/grid cha vô hiệu hoá `sm:w-auto`.
- Phạm vi: sửa cả ba nút — Lưu form Thông tin chung ở Cài đặt workspace (thêm `w-full lg:w-auto lg:justify-self-start`, giữ `lg:col-span-2`), Đổi mật khẩu ở Platform Console và Portal (thêm `sm:self-start`, giữ `w-full sm:w-auto`); mobile giữ full width nhãn căn giữa; nút auth/chấp nhận lời mời trong card hẹp giữ full width theo chốt chủ dự án. Ghi luật chiều rộng nút trong card/form kèm mẫu class chuẩn, cảnh báo kéo giãn ngầm và ngoại lệ vào `docs/UI_GUIDELINES.md` §11. Không chạm FE-044 (màu brand trắng) trong đợt này, không đổi hành vi/API/i18n.
- Acceptance Criteria: tsc + Vitest + next build PASS; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt ba màn hình ở desktop (nút vừa nội dung, căn trái) và mobile (full width).

## BE-027 — SA-4 backend: quản lý người dùng xuyên agency + quản lý tài khoản nền tảng Platform Console (DEC-040 D4 + D7)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-027-platform-users-accounts · PR: —
- Blocked by: — (SA-3 BE-026/FE-045 đã merge; lát cuối trục SA-0 đến SA-4 theo DEC-040)
- Nguồn: DEC-040 chốt D4 mức (b) — xem membership xuyên agency + vô hiệu hoá/kích hoạt danh tính kèm thu hồi token ngay, không đặt mật khẩu hộ — và D7 lật lại: quản lý tài khoản nền tảng qua giao diện chỉ Super Admin (quyền `platform.accounts.manage`), Artisan chỉ còn bootstrap/khôi phục; khảo sát mở rộng mục SA-4; contract `docs/PLATFORM_CONTRACT.md` §5.5.
- Phạm vi: `GET /v1/platform/users` (tìm theo tên/email + phân trang) và `GET /v1/platform/users/{id}` (chi tiết danh tính + toàn bộ membership xuyên agency kèm agency/kind/vai trò/client/trạng thái khoá) cổng quyền `platform.users.view` cả 3 role; `POST .../users/{id}/deactivate` + `/reactivate` cổng `platform.users.deactivate` (Customer Service 403) — vô hiệu hoá đặt `users.is_active=false` và xoá toàn bộ token trong cùng transaction, token còn sót bị `ResolveTenant` và luồng select/switch từ chối `ACCOUNT_DISABLED`, kích hoạt lại không khôi phục token cũ; ghi audit `user.deactivated`/`user.reactivated`. Tài khoản nền tảng cổng `platform.accounts.manage` chỉ Super Admin: `GET/POST /v1/platform/accounts` (validate như `platform:create`, email trùng 422), `PATCH .../accounts/{id}` sửa tên/vai trò, `POST .../deactivate` + `/reactivate` dùng cơ chế `is_active` + thu hồi token của BE-022; chốt chặn: không tự vô hiệu hoá chính mình (`CANNOT_DEACTIVATE_SELF`), không vô hiệu hoá/hạ vai trò Super Admin cuối cùng còn hoạt động (`PLATFORM_LAST_SUPER_ADMIN`); ghi audit `account.created`/`account.updated`/`account.deactivated`/`account.reactivated`, metadata không chứa mật khẩu. Không migration (`users.is_active` và `platform_users.is_active` đã có), không đặt lại mật khẩu hộ.
- Acceptance Criteria: PHPUnit full suite PASS gồm test mới (tìm kiếm + chi tiết membership xuyên agency; vô hiệu hoá giết token + chặn đăng nhập + token còn sót bị từ chối, kích hoạt lại đăng nhập được; Customer Service xem được nhưng deactivate 403; tài khoản nền tảng CRUD + chốt chặn tự khoá mình/Super Admin cuối; Platform Admin vào accounts 403; staff/Portal/guest 401; audit đúng một dòng mỗi hành động, không chứa mật khẩu); byte-check đạt chuẩn.

## FE-046 — SA-4 frontend: trang Người dùng + trang Tài khoản nền tảng Platform Console (DEC-040)
- Assignee: Muse (chủ dự án uỷ quyền ngoại lệ do OpenCode hết quota) · Level: L2 · Status: DONE
- Branch: fe/FE-046-platform-users-accounts · PR: —
- Blocked by: — (BE-027 đã merge PR #208)
- Nguồn: DEC-040 chốt D4 mức (b) + D7 lật lại; contract `docs/PLATFORM_CONTRACT.md` §5.5.
- Phạm vi dự kiến: trang Người dùng (ô tìm kiếm tên/email + bảng kết quả, chi tiết danh tính + bảng membership xuyên agency, nút Vô hiệu hoá/Kích hoạt qua ConfirmDialog intent danger — dialog nói rõ vô hiệu hoá ảnh hưởng mọi agency của người đó; chỉ hiện khi có quyền `platform.users.deactivate`); trang Tài khoản nền tảng chỉ hiện với quyền `platform.accounts.manage` (danh sách, tạo tài khoản, sửa tên/vai trò, vô hiệu hoá/kích hoạt, ẩn thao tác tự khoá mình); thêm nhãn hành động `user.deactivated`/`user.reactivated`/`account.*` cho trang Nhật ký kiểm toán; parity i18n EN = VI; nút trong card theo luật chủ dự án 2026-12-11 (desktop vừa nội dung, mobile full width).
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## BE-026 — SA-3 backend: xoá workspace (agency) dạng xoá mềm Platform Console (DEC-040 D3)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-026-platform-agency-delete · PR: —
- Blocked by: — (SA-5 audit BE-025/FE-043 đã merge; thứ tự lát SA-3 sau SA-5 theo DEC-040)
- Nguồn: DEC-040 chốt D3 (xoá mềm "tạm thời", điều kiện tiên quyết agency đã khoá, xác nhận gõ lại slug, không khôi phục qua UI đợt này, quyền `platform.agencies.delete` chỉ Super Admin) + khảo sát mở rộng mục SA-3; contract `docs/PLATFORM_CONTRACT.md` §5.4.
- Phạm vi: `DELETE /v1/platform/agencies/{id}` cổng quyền `platform.agencies.delete` (platform_admin/customer_service 403, token staff/Portal 401); chưa khoá → 422 `AGENCY_DELETE_REQUIRES_LOCK`; slug xác nhận sai/thiếu → 422 `AGENCY_DELETE_SLUG_MISMATCH`; không tồn tại/đã xoá mềm → 404. Xoá mềm bằng `SoftDeletes` sẵn có của `Agency` (không migration), thu hồi token agency lần nữa trong cùng transaction, ghi audit `agency.deleted` qua PlatformAudit. Sau xoá agency biến khỏi list/detail/overview; membership của agency đã xoá không còn được chào ở luồng đăng nhập, select/switch và token còn sót bị từ chối như agency khoá, lời mời chờ vào agency đã xoá không mở đường đăng nhập invitation-only. Slug vẫn bị chiếm (unique index + validate tạo agency đều tính cả bản ghi xoá mềm) — tạo lại cùng slug bị 422, ghi rõ trong contract. Không xoá cứng dữ liệu con, không khôi phục qua UI.
- Acceptance Criteria: PHPUnit full suite PASS gồm test xoá agency mới (xoá đúng + audit một dòng + biến khỏi list/detail/overview; chưa khoá/sai slug 422 không xoá; 403/401; xoá lần hai 404; thành viên không đăng nhập được vào workspace đã xoá; slug vẫn bị chiếm); byte-check đạt chuẩn.

## FE-045 — SA-3 frontend: nút xoá workspace + dialog gõ slug xác nhận Platform Console (DEC-040 D3)
- Assignee: Muse (chủ dự án uỷ quyền ngoại lệ, OpenCode hết quota) · Level: L2 · Status: DONE
- Branch: fe/FE-045-platform-agency-delete · PR: —
- Nguồn: DEC-040 chốt D3 + khảo sát mục SA-3; contract `docs/PLATFORM_CONTRACT.md` §5.4.
- Phạm vi dự kiến: ở trang chi tiết agency, nút Xoá workspace theo quy tắc danger chỉ hiện khi có quyền `platform.agencies.delete` và agency đang khoá; dialog xác nhận yêu cầu gõ lại đúng slug mới cho bấm Xoá (mẫu xác nhận mạnh, ConfirmDialog hiện tại chưa hỗ trợ ô nhập — mở rộng nhẹ hoặc dựng dialog riêng); xoá thành công quay về danh sách agency; lỗi 422/403 hiện bản địa hoá, không mã thô; parity i18n EN = VI, thêm nhãn hành động `agency.deleted` cho trang Nhật ký kiểm toán.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## FIX-084 — Script nghiệm thu web trên Windows PowerShell 5.1 + lệnh chạy trong tài liệu local
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fix/FIX-084-web-prod-ps1-encoding · PR: —
- Blocked by: —
- Nguồn: Chủ dự án báo ngày 2026-12-10 khi chạy `scripts/web-prod.ps1` trên Windows: PowerShell báo ParserError thiếu Catch/Finally và thiếu dấu đóng ngoặc, dù cấu trúc try/catch trong repo cân bằng. Kiểm chứng byte cho thấy file là UTF-8 không BOM và chứa ký tự tiếng Việt cùng dấu gạch dài; Windows PowerShell 5.1 đọc file `.ps1` không BOM theo ANSI/Windows-1252 nên nội dung đa byte bị phá và làm hỏng bước parse.
- Phạm vi: chuyển toàn bộ comment và ký tự ngoài ASCII trong `scripts/web-prod.ps1` sang ASCII thuần, giữ nguyên logic lệnh; file sau sửa không BOM và dùng LF. Bổ sung vào `docs/LOCAL_RUN_GUIDE.md` chuỗi lệnh lấy code, khởi động stack, kiểm tra container, chạy script nghiệm thu và tạo tài khoản Platform Console theo hệ điều hành Windows (PowerShell) / Ubuntu-Linux (bash), gồm cổng mặc định, ghi chú override cổng và đối chiếu `/build-info.json`. Không đổi logic Docker, API, giao diện hay dữ liệu.
- Acceptance Criteria: `scripts/web-prod.ps1` đạt 100% ASCII, không BOM, LF; Chủ dự án pull branch và chạy script thành công trên Windows PowerShell 5.1; guide có đủ lệnh theo hai hệ điều hành và không nhắc địa điểm sử dụng máy; byte-check đạt chuẩn.
## BE-025 — SA-5 backend: nhật ký kiểm toán Platform Console (audit log, DEC-040)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-025-platform-audit-log · PR: —
- Blocked by: — (SA-2 backend BE-024 đã merge; thứ tự lát SA-5 trước SA-3/SA-4 theo DEC-040)
- Nguồn: DEC-040 (audit log ở SA-5, actor là tài khoản nền tảng kèm ảnh chụp vai trò, không khoá ngoại cứng — chốt E7; đảo ngược một phần DEC-033) + khảo sát mở rộng quản trị hệ thống mục SA-5; contract `docs/PLATFORM_CONTRACT.md` §5.3.
- Phạm vi: migration tạo bảng `platform_audit_logs` (actor id/tên/email/vai trò ảnh chụp không FK, action key ổn định, đối tượng loại + id + nhãn ảnh chụp, metadata JSON an toàn, IP, `created_at`; chỉ ghi, không sửa/xoá qua API). Điểm ghi duy nhất `App\Support\PlatformAudit` (mẫu Notifier), ghi trong cùng transaction với hành động chính: `agency.created` (kèm email Owner, không mật khẩu), `agency.updated` (trường đã đổi kèm giá trị cũ/mới), `agency.locked`, `agency.unlocked`; metadata được lọc bỏ mọi key mang tên mật khẩu/token/secret. Đăng nhập platform không ghi audit ở lát này (khảo sát SA-5 chỉ gồm thao tác quản trị). Endpoint đọc `GET /v1/platform/audit-logs` cổng quyền `platform.audit.view` (super_admin + platform_admin; customer_service 403), phân trang chuẩn, lọc theo `action`/`target_type`/`target_id`, mới nhất trước; token staff/Portal 401. SA-3/SA-4 ghi tiếp cùng cơ chế khi tới lượt.
- Acceptance Criteria: PHPUnit full suite PASS gồm test audit mới (tạo/khoá/mở khoá/sửa agency mỗi hành động đúng một dòng kèm ảnh chụp actor + vai trò; PATCH ghi cũ/mới và không chứa secret; hành động thất bại không ghi dòng; xoá tài khoản nền tảng không mất dòng audit; phân trang + lọc; 403/401); byte-check đạt chuẩn; máy nghiệm thu chạy `docker compose exec api php artisan migrate`.

## FE-043 — SA-5 frontend: trang Nhật ký kiểm toán Platform Console (DEC-040)
- Assignee: Muse (chủ dự án uỷ quyền ngoại lệ, OpenCode hết quota) · Level: L2 · Status: DONE
- Branch: fe/FE-043-platform-audit-log-v2 · PR: —
- Blocked by: — (BE-025 đã merge)
- Nguồn: DEC-040 + khảo sát mục SA-5; contract `docs/PLATFORM_CONTRACT.md` §5.3.
- Phạm vi: trang Nhật ký kiểm toán trong Platform Console theo mẫu đã duyệt: bảng thời gian — người thực hiện (tên + vai trò bản địa hoá), hành động (nhãn i18n theo action key), đối tượng (nhãn + id), chi tiết thay đổi khi có, thời gian; bộ lọc theo loại hành động và đối tượng; mục điều hướng hiện theo quyền `platform.audit.view`; phân trang chuẩn; parity i18n EN = VI từ đầu.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## FE-044 — Chốt chặn tương phản màu brand trắng/gần trắng phía Portal (làm trong FE-053)
- Assignee: Muse (chủ dự án uỷ quyền) · Level: L2 · Status: DONE
- Branch: feat/FE-053-portal-refinements-avatar · PR: —
- Blocked by: — (chủ dự án đưa vào đợt FE-053 ngày 2026-12-14)
- Nguồn: Chủ dự án bổ sung ngày 2026-12-11 khi soi Portal: agency đặt `brand_color` trắng hoặc gần trắng thì các phần tử Portal dùng biến `--brand` tàng hình trên nền trắng.
- Phạm vi dự kiến: chốt chặn tương phản cho màu thương hiệu — cảnh báo/chặn ở Workspace Settings khi màu quá sáng và/hoặc suy ra biến thể đọc được phía Portal (đổi màu chữ/nền suy ra từ `--brand`); chi tiết chốt khi tới lượt làm, kèm mẫu/demo màu khớp mã production theo quy ước chủ dự án.
- Acceptance Criteria: chốt khi phân công.

## FIX-085 — Căn giữa nút Lưu ở Cài đặt workspace + gọn hàng file Portal trong chi tiết dự án
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fix/FIX-085-settings-save-button-portal-file-row · PR: —
- Blocked by: —
- Nguồn: Chủ dự án chụp màn hình báo lỗi UI ngày 2026-12-11 (nút "Lưu thay đổi" ở `/vi/settings` full width nhưng icon + nhãn dồn về trái; hàng file trong mục Cổng khách hàng ở chi tiết dự án thiếu logic thị giác). Chủ dự án uỷ quyền Muse làm FE trực tiếp vì OpenCode ở máy công ty hết quota.
- Phạm vi: (1) Nút Lưu form Thông tin chung ở Settings là grid item `lg:col-span-2` giãn full width nhưng thiếu `justify-center` — thêm căn giữa nội dung theo quy ước nút full-width nhãn căn giữa (§2); rà các nút Lưu full-width cùng mẫu trong Settings/form tương tự, không đổi màu/kích thước. (2) Hàng file tab File của khối Cổng khách hàng trong chi tiết dự án phía Workspace: ô icon loại file bên trái; khối giữa gồm tên file một dòng ellipsis + dòng meta gọn (avatar + người tải + ngày bản địa hoá) kèm chip trạng thái hiển thị Portal không viền (icon + nhãn khớp trạng thái, cùng mẫu chip của task trong cùng trang); bỏ nút icon mắt phía phải trùng ý nghĩa với chip và mục bật/tắt trong kebab; hành động bật/tắt hiển thị, tải xuống, xoá giữ trong kebab ActionMenu dùng chung; giữ nguyên hành vi và API, không thêm key i18n.
- Acceptance Criteria: tsc + Vitest + next build PASS; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## BE-024 — SA-2 backend: chi tiết agency sâu + chỉnh sửa cơ bản Platform Console (DEC-040 D6)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-024-platform-agency-detail · PR: —
- Blocked by: — (SA-1 đã đóng: BE-023 + FE-041 merge)
- Nguồn: DEC-040 chốt D6 + khảo sát mở rộng quản trị hệ thống mục SA-2; thứ tự lát SA-0 → SA-1 → SA-2 → SA-5 → SA-3 → SA-4.
- Phạm vi: mở rộng `GET /v1/platform/agencies/{id}` (quyền `platform.agencies.view`) thành chi tiết sâu: thông tin agency đầy đủ + counters thống nhất cách đếm active-only như BE-023, `locked_by` phân giải thành `{id, name, email}` của tài khoản nền tảng (list/overview giữ id thô), Owner hiện tại, danh sách membership nhân sự (vai trò, trạng thái, lần đăng nhập gần nhất) và membership khách hàng kèm client, 5 dự án + 5 hoá đơn gần nhất chỉ trường hiển thị an toàn, trạng thái brand (`brand_color`, có logo hay chưa — chỉ xem theo D6, không trả `logo_path` thô) và trạng thái cấu hình thanh toán (chỉ có/chưa, không lộ số tài khoản). Endpoint mới `PATCH /v1/platform/agencies/{id}` cổng quyền `platform.agencies.update` (super_admin + platform_admin; customer_service 403): chỉ sửa `name`, `base_currency`, `timezone`, validate như Workspace Settings; slug bất biến — gửi slug khác bị từ chối 422, gửi lại slug hiện tại thì chấp nhận; không sửa brand/logo. Đọc/ghi xuyên agency trong `Tenant::bypass()` có comment lý do; cách ly token chéo bề mặt 401 giữ nguyên. Response ghi vào `docs/PLATFORM_CONTRACT.md` §5.2. Không migration.
- Acceptance Criteria: PHPUnit full suite PASS gồm test chi tiết sâu mới (đủ mục sâu + `locked_by` là tên; PATCH sửa 3 trường; customer_service PATCH 403 nhưng xem được; validate currency/timezone sai 422; slug bất biến; agency không tồn tại/soft-deleted 404; token staff/Portal 401); byte-check đạt chuẩn.

## FE-042 — SA-2 frontend: trang chi tiết agency sâu + form sửa thông tin cơ bản Platform Console (DEC-040 D6)
- Assignee: Muse (chủ dự án uỷ quyền ngoại lệ ngày 2026-12-11 do OpenCode hết quota) · Level: L2 · Status: DONE
- Branch: fe/FE-042-platform-agency-detail · PR: —
- Blocked by: — (BE-024 đã merge PR #200)
- Nguồn: DEC-040 chốt D6 + khảo sát mục SA-2; contract `docs/PLATFORM_CONTRACT.md` §5.2.
- Phạm vi: trang chi tiết agency thêm các khối Owner, Thành viên nhân sự, Membership khách hàng, Dự án gần đây, Hoá đơn gần đây, trạng thái brand/thanh toán chỉ xem; `locked_by` hiện tên người khoá; form sửa `name`/`base_currency`/`timezone` hiện theo quyền `platform.agencies.update` (customer_service chỉ xem), slug hiển thị chỉ đọc; parity i18n EN = VI từ đầu.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## BE-023 — SA-1 backend: dashboard tổng quan hệ thống Platform Console (DEC-040 D5)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: feat/BE-023-platform-overview · PR: —
- Blocked by: — (SA-0 đã đóng: BE-022 + FE-040 merge)
- Nguồn: DEC-040 chốt D5 + khảo sát mở rộng quản trị hệ thống mục SA-1; thứ tự lát SA-0 → SA-1 → SA-2 → SA-5 → SA-3 → SA-4.
- Phạm vi: endpoint mới `GET /v1/platform/overview` sau guard `platform`, cổng quyền `platform.overview.view` (cả 3 role), chạy trong `Tenant::bypass()` có comment lý do, cách ly token chéo bề mặt 401 giữ nguyên. Chỉ số đúng bộ D5: tổng agency, agency đang khoá, tổng danh tính (`users`), membership nhân sự đang hoạt động, membership khách hàng đang hoạt động (chỉ đếm active), tổng dự án, tổng hoá đơn, agency tạo trong 30 ngày gần nhất; không cộng doanh thu toàn hệ thống. Hai danh sách rút gọn tối đa 5: agency mới nhất và agency đang bị khoá (khoá gần nhất trước), dùng lại `PlatformAgencyResource` kèm counters; counters dùng chung một cách đếm cho list/detail/overview, `staff_members` chỉ đếm membership nhân sự đang hoạt động theo DEC-040. Response `{data: {metrics, recent_agencies, locked_agencies}}` ghi vào `docs/PLATFORM_CONTRACT.md`. Không migration.
- Acceptance Criteria: PHPUnit full suite PASS gồm test overview mới (3 role gọi được; guest + token staff/Portal → 401; đếm đúng với membership deactivated không được đếm và cửa sổ 30 ngày; hai danh sách đúng thứ tự + giới hạn 5); byte-check đạt chuẩn.

## FE-041 — SA-1 frontend: trang dashboard tổng quan hệ thống Platform Console (DEC-040 D5)
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fe/FE-041-platform-overview · PR: —
- Blocked by: — (BE-023 merged)
- Nguồn: DEC-040 chốt D5 + khảo sát mục SA-1; ghi chú chủ dự án khi nghiệm thu FE-040 (2026-12-10): nội dung Platform Console kéo full width, căn chỉnh như Workspace.
- Phạm vi: trang tổng quan trong khung sidebar hiện có, mục điều hướng Tổng quan hiện theo quyền `platform.overview.view`, thẻ chỉ số theo bộ D5 (có icon), hai danh sách agency mới nhất / đang bị khoá bấm sang chi tiết; khung nội dung toàn bề mặt nền tảng kéo full width căn chỉnh như Workspace (§17) theo ghi chú chủ dự án; parity i18n EN = VI từ đầu.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## BE-022 — SA-0 backend: nền Platform Console (đổi tên realm + role/quyền/`is_active`) theo DEC-040
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: feat/BE-022-platform-console-foundation · PR: —
- Blocked by: — (không phụ thuộc, làm trước mọi lát SA)
- Nguồn: DEC-040 — chủ dự án chốt D1–D8 (khảo sát mở rộng quản trị hệ thống) và E1–E7 (đề xuất kiến trúc Platform Console) ngày 2026-12-10, tất cả theo khuyến nghị. Đây là lát nền SA-0 đứng đầu thứ tự SA-0 → SA-1 → SA-2 → SA-5 → SA-3 → SA-4 (SA-6 tuỳ chọn cuối); không thêm tính năng quản trị cho người dùng cuối, chỉ đổi khung để các lát sau xây đúng một lần.
- Phạm vi: (1) Đổi tên realm phía backend: guard/ability `super_admin` thành `platform`, API prefix `/v1/super-admin` thành `/v1/platform`; token khác bề mặt vẫn bị 401 hai chiều như hiện tại; endpoint nền tảng tiếp tục chạy ngoài tenant context theo cơ chế bypass có comment lý do. (2) Migration cộng cột `role` (string, mặc định `super_admin` cho tài khoản hiện có) và `is_active` (mặc định true) vào bảng tài khoản nền tảng — tài khoản hiện tại không phải tạo lại, mật khẩu giữ nguyên, chỉ đăng nhập lại một lần do đổi ability/cookie. (3) Config quyền của realm theo hình mẫu DEC-018 (role key + quyền mã máy + hợp quyền theo role) cho 3 role v1 `super_admin` / `platform_admin` / `customer_service`, kèm middleware kiểm quyền theo route với mặc định chặn khi route chưa khai quyền; hai quyền huỷ diệt `agencies.delete` và `accounts.manage` chỉ thuộc `super_admin`. (4) Đăng nhập chặn tài khoản `is_active = false`; vô hiệu hoá tài khoản nền tảng là xoá toàn bộ token của tài khoản đó ngay. (5) Lệnh Artisan `platform:create` nhận thêm tuỳ chọn role, giữ alias `super-admin:create` với hành vi cũ (tạo role `super_admin`) cho bootstrap/khôi phục. (6) Giấy tờ kèm theo trong cùng lát: hợp đồng bề mặt `docs/SYSTEM_ADMIN_CONTRACT.md` chuyển thành hợp đồng Platform (hoặc ghi supersede), câu chữ `docs/UI_GUIDELINES.md` §18 và `docs/LOCAL_RUN_GUIDE.md` cập nhật theo tên mới. Không đụng bảng `agencies` hay dữ liệu tenant nào; không impersonation, không billing/plans (DEC-040 giữ nguyên phần loại trừ còn lại của DEC-033).
- Acceptance Criteria: PHPUnit full suite PASS, gồm test cách ly 401 chéo bề mặt giữ xanh sau đổi tên và test role mới (tài khoản `customer_service` gọi endpoint tạo/khoá agency → 403; tài khoản bị vô hiệu hoá → token chết ngay và đăng nhập lại bị chặn; tài khoản hiện có nhận `role = super_admin` sau migration); migration kiểm chứng trên MySQL trước khi merge; byte-check đạt chuẩn.
- Ghi chú thứ tự: các lát SA-1 (dashboard), SA-2 (chi tiết/sửa agency), SA-5 (audit log), SA-3 (xoá workspace soft delete), SA-4 (người dùng + tài khoản nền tảng) sẽ được tạo task khi tới lượt theo thứ tự DEC-040 — không cấp ID trước.

## FE-040 - SA-0 frontend: đổi tên bề mặt `/super-admin` thành `/platform` + khung sidebar theo role (DEC-040)
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fe/FE-040-platform-console-shell · PR: -
- Blocked by: BE-022 + chủ dự án duyệt mẫu Platform Console (đã gỡ bởi BE-022 merge; khung theo mẫu đã duyệt)
- Nguồn: DEC-040 — chủ dự án chốt D1–D8 và E1–E7 ngày 2026-12-10. Phần frontend của lát nền SA-0; mẫu giao diện Platform Console (7 màn hình, chuyển vai trò xem quyền) đang chờ chủ dự án xem và duyệt trước khi triển khai khung.
- Phạm vi: (1) Đổi tên bề mặt phía frontend một lần tới nơi: route `/[locale]/super-admin/**` thành `/[locale]/platform/**`, BFF `app/api/super-admin/**` thành `app/api/platform/**`, cookie `super_admin_token` thành `platform_token`, thư mục `lib/super-admin/` thành `lib/platform/`, namespace i18n `SuperAdmin` thành `Platform` (chuyển nguyên key, giữ parity EN = VI); tiêu đề header thành "Platform Console" / "Quản trị nền tảng" qua i18n; favicon đỏ sẫm `#991B1B` giữ nguyên (§18). Chấp nhận đăng nhập lại một lần, URL cũ 404, không dựng redirect. (2) Khung điều hướng mới: sidebar theo ngôn ngữ thiết kế Workspace (§17 — sáng, không đường viền, nhãn nhóm, thẻ người dùng ở chân sidebar) với nhận diện đỏ sẫm của bề mặt nền tảng; mục điều hướng hiện theo quyền của role đang đăng nhập — không gian nào role không được cấp quyền thì không hiện (đúng định nghĩa "workspace" trong DEC-040). (3) Trang tài khoản hiển thị role của tài khoản nền tảng đang đăng nhập. Không thêm tính năng quản trị mới trong lát này (dashboard, chi tiết agency sâu, audit, xoá workspace, quản lý người dùng thuộc các lát SA-1 đến SA-4).
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI giữ nguyên sau đổi namespace; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt theo mẫu Platform Console đã duyệt, gồm kiểm tra chuyển role thấy điều hướng rút gọn đúng quyền.

## FIX-067 — Favicon riêng theo bề mặt
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fix/FIX-067-surface-favicons · PR: —
- Blocked by: —
- Nguồn: Quy tắc FIX-067 đã chốt từ trước — mỗi bề mặt một màu favicon riêng. Bộ màu vốn là đề xuất của Muse chờ duyệt; Chủ dự án chốt ngày 2026-12-09 theo đúng đề xuất: staff Workspace = violet `#7B61FF`, Portal = emerald `#0E7C66` (màu brand mặc định của Portal), Super Admin = đỏ sẫm. Task vốn thuộc nhóm việc giao cho phiên OpenCode FE; Chủ dự án quyết định ngày 2026-12-09 chuyển sang Muse làm trực tiếp (cùng ngoại lệ như FE-036/FE-037/FIX-058/059/065) vì OpenCode ở máy công ty liên tục hết quota ("Free usage exceeded", ở nhà thì bình thường).
- Phạm vi: trước FIX này cả hệ thống dùng chung một favicon — `generateMetadata` ở `[locale]/layout.tsx` gắn `/logo-violet.svg` cho mọi bề mặt. Nay mỗi bề mặt phục vụ favicon của riêng mình qua metadata `icons` theo layout: ba file mới trong `public/` suy từ cùng dấu hiệu logo (ô vuông bo góc + nét chữ B trắng, giữ nguyên hình học của họ `logo-*.svg`) trên nền màu đặc đúng mã bề mặt — `favicon-violet.svg` (`#7B61FF`), `favicon-emerald.svg` (`#0E7C66`), `favicon-red.svg` (đỏ sẫm `#991B1B` — Tailwind red-800, do Muse chọn trong dải "đỏ sẫm trưởng thành" và ghi rõ tại đây theo yêu cầu brief). Gắn: layout gốc `[locale]` giữ violet làm mặc định (trang staff auth — login/accept-invitation/select-agency — và trang không thuộc bề mặt nào như root redirect/not-found dùng mặc định này); layout `(app)` khai báo tường minh violet; layout `portal` override emerald cho toàn bộ route Portal (landing công khai, login, account, accept-invitation); layout `super-admin` override đỏ sẫm. Không đổi logo hiển thị trong trang, không đổi key i18n (parity giữ 1244 = 1244), không đổi logic/API.
- Kiểm chứng độ đọc ở 16px: raster hoá thật 16×16 cả ba file (Chromium canvas) — nét chữ B trắng đọc rõ trên cả ba nền; không cần biến thể đơn giản hoá.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI giữ nguyên 1244 = 1244; kiểm chứng thật bằng bản build — curl HTML trang login staff / trang Portal / trang login Super Admin cho thấy thẻ `link rel="icon"` trỏ đúng file của từng bề mặt và cả ba file icon trả 200; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## FIX-065 — Placeholder song ngữ cho mọi ô nhập
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fix/FIX-065-bilingual-placeholders · PR: —
- Blocked by: —
- Nguồn: Quy tắc FIX-065 đã chốt từ trước — mọi ô input phải có placeholder song ngữ qua i18n (vi + en), dạng gợi ý/ví dụ ngắn theo đúng trường dữ liệu, ngoại trừ ô giá trị bảo mật. Task vốn thuộc nhóm việc giao cho phiên OpenCode FE; Chủ dự án quyết định ngày 2026-12-09 chuyển sang Muse làm trực tiếp (cùng ngoại lệ như FE-036/FE-037) vì OpenCode ở máy công ty liên tục hết quota ("Free usage exceeded", ở nhà thì bình thường).
- Phạm vi: rà soát toàn bộ input/textarea/select trong `apps/web/src` trên cả ba bề mặt (Workspace staff, Portal, Super Admin). Ô chữ/số/textarea đang thiếu placeholder → gắn placeholder qua khóa i18n mới `placeholders.*` đặt trong namespace của trang đó (Clients/Leads/Projects/Finance/Teams/Profile/Settings/SuperAdmin.agencyNew/Portal.accept/Portal.account); placeholder sẵn có đang hardcode thì chuyển i18n. NGOẠI TRỪ, không đặt placeholder: ô giá trị bảo mật (mật khẩu hiện tại/mật khẩu mới/xác nhận mật khẩu, mật khẩu chủ agency khi tạo ở Super Admin, mã bí mật); ô ngày/giờ — trình duyệt tự hiển thị gợi ý định dạng theo locale và thuộc tính placeholder không được Chrome/Safari hỗ trợ cho `type=date`/`datetime-local` (9 ô date + 1 ô datetime-local, gồm ngày phát hành/hạn hóa đơn, ngày bắt đầu/hạn dự án, hạn milestone/task, ngày ghi thanh toán, khoảng ngày ở Reports, giờ hoạt động ở chi tiết lead); checkbox/file/color/hidden (placeholder không hiển thị); ô chỉ đọc luôn có giá trị (email ở Profile, slug ở Settings). Select/dropdown đã rà 54 lượt dùng: 3 lượt đã có placeholder i18n từ trước; còn lại luôn hiển thị nhãn (option rỗng "Tất cả…/—/Chọn…" ở bộ lọc và các select tuỳ chọn, hoặc giá trị enum đặt sẵn ở form) nên không bao giờ ở trạng thái trống — không thay đổi. Ô hex màu brand ở Settings giữ placeholder "#0E7C66" sẵn có (mã màu, không phụ thuộc ngôn ngữ). Không đổi logic/validation/API; không đổi màu/kích thước ô nhập.
- Kết quả: 73 ô được gắn placeholder trên 19 file (form tạo/sửa khách hàng 20 ô, lead 14 ô, dự án + milestone + task 8 ô, thông tin thanh toán ở trang riêng + Settings 9 ô, ghi thanh toán + form hóa đơn 4 ô, Profile 3 ô, thành viên 3 ô, nhóm 4 ô, lời mời 1 ô, nhận lời mời staff + Portal 2 ô, tài khoản Portal 1 ô, tạo agency Super Admin 4 ô); thêm 49 khóa i18n mới cho mỗi ngôn ngữ (parity 1191 → 1240 = 1240). Ô bảo mật bỏ qua (không gắn mới): 2 ô mật khẩu ở Profile, ô đặt mật khẩu ở hai trang nhận lời mời (staff + Portal), ô mật khẩu chủ agency ở Super Admin tạo agency, cùng các ô mật khẩu/token đã có placeholder i18n từ trước ở các form đăng nhập/đặt lại mật khẩu/đổi mật khẩu Portal + Super Admin (giữ nguyên, không gỡ).
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI bằng nhau tuyệt đối; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## FE-037 — Tiết chế màu nút bấm toàn Workspace
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fe/FE-037-button-color-restraint · PR: —
- Blocked by: —
- Nguồn: Chủ dự án yêu cầu ngày 2026-12-08 sau khi nghiệm thu FE-036 đạt: "các button hạn chế để không màu" — giảm màu ở nút bấm, giữ tổng thể trung tính. Task vốn giao phiên OpenCode FE; Chủ dự án quyết định ngày 2026-12-09 chuyển sang Muse làm trực tiếp (cùng ngoại lệ như FE-036) vì OpenCode ở máy công ty liên tục hết quota ("Free usage exceeded", ở nhà thì bình thường).
- Phạm vi: rà soát toàn bộ nút bấm Workspace staff (`(app)/**` + component dùng chung phía staff). Chuẩn áp dụng: mỗi view tối đa MỘT nút chính violet; nút phụ/huỷ/đóng và submit của các form section nội tuyến luôn hiển thị trên trang chi tiết (thêm liên hệ/ghi chú/hoạt động/tài khoản Portal/checklist/bình luận...) → trung tính (viền `border-border` + hover `bg-accent`, chữ foreground — khớp đúng kiểu nút Huỷ sẵn có cạnh chúng); nút mang màu ngữ nghĩa (amber "force convert") → trung tính, màu ngữ nghĩa chỉ còn ở chip/badge và chữ trạng thái; nút chữ mang màu thương hiệu ở vai trò hành động phụ (kích hoạt tài khoản Portal, "đánh dấu đã đọc"/"xem tất cả" trong chuông thông báo) → chữ slate-700. Giữ nguyên: nút nguy hiểm theo quy tắc danger đã chốt; nút chính violet của view (CTA header các trang danh sách + submit của form tạo mà CTA đó mở, submit của dialog, "Convert" ở chi tiết lead, "Send" ở chi tiết hoá đơn — trạng thái draft/sent không bao giờ hiện cùng form ghi thanh toán nên mỗi trạng thái chỉ có một violet, submit chính của Profile/Settings/chi tiết thành viên/form hoá đơn); trạng thái active của Pagination và gạch chân tab đang chọn (chỉ báo trạng thái, đã chốt ở FE-036). Chỉ đổi màu: không đổi kích thước/padding/bán kính/icon đầu nút; không thêm khóa i18n (parity giữ 1191 = 1191); không đụng Portal/Super Admin và không thay đổi component dùng chung nào (ConfirmDialog/Pagination/Forbidden/ActionMenu giữ nguyên) nên không có hiệu ứng lan tỏa.
- Kết quả: 22 nút trung tính hoá trên 10 file (chi tiết lead: thêm liên hệ/ghi chú/hoạt động + force-convert amber; chi tiết khách hàng: thêm liên hệ/ghi chú/tạo tài khoản Portal + nút chữ "kích hoạt"; chi tiết dự án: 3 nút mở dialog ở header section + gán team + gửi bình luận Portal + tạo yêu cầu duyệt; chi tiết task: thêm checklist + bình luận; hoá đơn: không đổi — Send và Ghi thanh toán không bao giờ hiện đồng thời; Profile: submit đổi mật khẩu; Settings: lưu thông tin thanh toán; chi tiết thành viên: lưu vai trò; chi tiết team: thêm thành viên; chuông thông báo: 2 nút chữ). Sau thay đổi, ở trạng thái nghỉ của mọi view, số nút còn nền/chữ màu ngoài violet-chính + danger = 0.
- Acceptance Criteria: tsc + Vitest + next build PASS; parity messages EN/VI giữ 1191 = 1191; byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt.

## FE-038 — Làm lại giao diện Client Portal (white-label theo agency, 4 phần)
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: fe/FE-038-portal-redesign · PR: —
- Blocked by: —
- Nguồn: Brief của chủ dự án ngày 2026-12-09 kèm hai mockup đã duyệt (trang Tổng quan + Chi tiết dự án). Portal là bề mặt cho KHÁCH của agency: white-label theo agency đang xem, chỉ để XEM và DUYỆT — không phải nơi làm việc như Workspace. Ngoài phạm vi tuyệt đối: nhắn tin/trao đổi (kể cả tab Discussion — ẩn trên Portal, không xoá logic backend), form gửi yêu cầu (ticket), đặt lịch họp.
- Phạm vi (4 phần, làm lần lượt, hết mỗi phần DỪNG chờ chủ dự án nghiệm thu): Phần 1 — Header white-label + nền dùng chung: ô logo agency (chưa có dữ liệu logo → ô vuông màu brand + chữ cái đầu tên agency), nút tên agency chuyển agency (dropdown chỉ khi khách có ≥2 client membership — dùng cơ chế switch-agency có sẵn của backend qua BFF Portal mới mirror bản staff), menu chỉ trỏ trang thật, chuyển ngôn ngữ dạng chữ VI/EN, bỏ logo Brewbase + nhãn "Partner Access" + dải ngữ cảnh FE-032 khỏi header, footer "Powered by Brewbase", biến brand `--brand`/`--brand-tint` ở phạm vi layout Portal (mặc định `#0E7C66` vì agency chưa có field logo/màu brand), nền trang `#F6F7F9`, font Inter scoped Portal, component dùng chung PortalCard (giá trị riêng của Portal: bo góc 14px + shadow theo brief, qua biến `--portal-card-*` — chốt chủ dự án khi nghiệm thu Phần 1). Phần 2 — Trang Tổng quan theo mockup (lời chào, thẻ việc cần xử lý, danh sách dự án + cột phụ). Phần 3 — Trang Chi tiết dự án theo mockup (header card + thanh giai đoạn milestone, bỏ 4 thẻ số + vòng tròn %, tab ngay dưới header không có tab Trao đổi, cột phụ mốc/tài chính/tài liệu). Phần 4 — Nghiệp vụ hiển thị cho khách: chỉ milestone + deliverable/file/cập nhật được bật `client_visible`; tiến độ theo milestone, không theo task; tài chính theo quyền phía khách (hệ thống chưa có phân quyền phía khách → tạm hiện tất cả + ghi chú tại đây); field dữ liệu còn thiếu (logo/màu brand của agency, trọng số milestone, bảng cập nhật tuần...) phải có ĐỀ XUẤT duyệt trước — không tự migrate.
- Acceptance Criteria: mỗi phần — tsc + Vitest + build PASS, parity messages EN/VI (khóa mới đủ hai ngôn ngữ), byte-check đạt chuẩn; Chủ dự án nghiệm thu bằng mắt trên bản chạy từ branch này theo mockup đã duyệt.
- Tiến độ: Phần 1 xong ngày 2026-12-09, chủ dự án nghiệm thu cùng ngày với 3 chốt: (1) header khách chưa đăng nhập giữ wordmark chữ "Brewbase" thuần — TẠM GIỮ như đã làm; (2) PortalCard dùng GIÁ TRỊ RIÊNG cho Portal theo brief (bo góc 14px + shadow 0 1px 2px rgba(16,24,40,.04), 0 4px 16px rgba(16,24,40,.06)) qua biến `--portal-card-radius`/`--portal-card-shadow` trên `.portal-scope` — KHÔNG dùng token Workspace (đã áp ngay sau nghiệm thu); (3) bề rộng khung nội dung — DUYỆT giữ như hiện tại, quyết cùng bố cục ở Phần 2. Rà soát trước khi làm: Portal session chỉ giữ membership hiện tại (không có danh sách membership phía FE); backend đã có `POST /v1/portal/auth/switch-agency` + `GET /v1/auth/memberships` nhưng Portal chưa có BFF/helper → đã dựng BFF Portal mirror bản staff (lọc kind=client) + helper `lib/portal-auth/memberships.ts` + `switchAgency` trong PortalAuth context. Route Portal thật: Tổng quan `/portal` + Hóa đơn `/portal/invoices` có trang; Dự án (không có trang danh sách), Duyệt (không có trang riêng — số chờ duyệt có nguồn thật ở `GET /api/portal/dashboard` → `pending_approvals.count`, badge sẽ gắn khi mục Duyệt có trang), Tài liệu (không có trang) → ẩn khỏi menu ở Phần 1. Agency không có field logo/màu brand (bảng `agencies` chỉ có name/slug/base_currency/timezone) → dùng mặc định `#0E7C66` + ô chữ cái đầu; đề xuất field để ở Phần 4. App chưa nạp Inter ở đâu cả → nạp scoped trong layout Portal. Token Workspace đã dùng cho PortalCard: `--radius-card: 1rem` (mockup 14px — lệch +2px, giữ một hệ token), `--shadow-soft` (tông slate 15/23/42 so với mockup 16/24/40 — cùng họ màu, thêm một lớp khuếch tán rộng). Màu chữ ánh xạ: `#101828`→slate-900, `#475467`→slate-600, `#667085`→slate-500. StatusDot chưa tạo ở Phần 1 (chưa có nơi dùng; sẽ tạo ở Phần 2). Header khách (chưa đăng nhập): giữ wordmark chữ "Brewbase" thuần (bỏ ô logo SVG + chip Partner Access) vì chưa có ngữ cảnh agency — điểm giả định cần chủ dự án xác nhận khi nghiệm thu Phần 1.
- Tiến độ Phần 2 (2026-12-09, chờ chủ dự án nghiệm thu): Trang Tổng quan làm lại theo mockup trên cùng branch. Ánh xạ dữ liệu (payload `GET /api/portal/dashboard` + chi tiết dự án): lời chào lấy `session.client.name`, dòng tóm tắt = `pending_approvals.count` + `unpaid_invoices.count`; thẻ "Chờ bạn duyệt" dùng `pending_approvals.items` (title + project_name + project_id — payload KHÔNG có hạn duyệt nên không hiện hạn) và nút "Xem và duyệt" trỏ `/portal/projects/{project_id}` (trang chi tiết hiện mặc định mở tab Tệp, tab Duyệt chọn tay — Phần 3 sẽ bố trí lại tab); thẻ Hóa đơn dùng `unpaid_invoices {count, total_due}` (payload không có hạn từng hóa đơn và không có currency — định dạng tiền theo quy ước hiện tại của Portal là USD như trang danh sách hóa đơn; đủ tiền thì hiện trạng thái đã thanh toán đủ + link lịch sử); thẻ dự án dùng `projects[]` (name/status/start_date/due_date) + milestone lấy bổ sung từ `GET /api/portal/projects/{id}` (chỉ milestone `client_visible`, kèm `progress_percent` từng milestone do backend tính trên task hiển thị trong milestone) — PhaseBar chia đoạn theo milestone, dòng "Giai đoạn x/y · tên milestone hiện tại" và "Mốc kế tiếp"; KHÔNG dùng `progress_percent` cấp dự án của dashboard (tính theo task) và bỏ vòng tròn %, bỏ khối Client ID, bỏ ô tìm kiếm dự án (mockup không có — tính năng FE-035 rút khỏi trang này). Component mới dùng chung: `StatusDot` (chấm 8px + chữ, 4 tông theo brief) và `PhaseBar` ở `components/portal/`. "Cập nhật gần đây": hệ thống KHÔNG có feed sự kiện cho khách → suy ra trung thực từ chính payload dashboard: sự kiện phê duyệt đang chờ (`pending_approvals.items`, `created_at`) + tệp mới (`recent_files`, kèm `uploaded_by`/`uploader_kind`, tên dự án tra từ danh sách dự án cùng payload), sắp xếp mới nhất trước, tối đa 5; không có cả hai nguồn thì ẩn khối. THIẾU DỮ LIỆU: thẻ "Người phụ trách phía agency" KHÔNG dựng được — DB có `projects.project_manager_id` + quan hệ `projectManager()` nhưng `PortalProjectResource` không serialize người phụ trách (cả dashboard lẫn chi tiết dự án đều không có) → ẩn cả thẻ ở cột phụ lẫn dòng "Phụ trách" trên thẻ dự án; đề xuất Phần 4: bổ sung `project_manager {id, name}` vào `PortalProjectResource` (chỉ tên hiển thị, đúng tinh thần docblock của resource). Bề rộng khung: giữ trục `max-w-7xl` (1280px) như header Phần 1, cột phụ ~1/3 (khoảng 405px ở 1280px, mockup khoảng 320px ở khung 1200px — cùng trục header/trang theo chốt chủ dự án). Thêm 19 khóa `Portal.overview.*` (EN + VI, parity 1130 → 1149); các khóa cũ `Portal.dashboard.*` không còn được trang này dùng (giữ nguyên trong messages, dọn sau nếu chủ dự án đồng ý). Skeleton theo khung mới (bản sao hình học PortalCard), trạng thái rỗng + responsive (cột phụ dồn xuống dưới `lg`) đã gồm.
- Tiến độ Phần 3 (2026-12-09, chờ chủ dự án nghiệm thu): Trang Chi tiết dự án làm lại theo mockup trên cùng branch. Rà soát payload `GET /api/portal/projects/{id}`: project (name/description/status/start_date/due_date; `progress_percent` + counts theo task — KHÔNG dùng), milestones chỉ `client_visible` sắp theo due_date (id/name/due_date/status planned|in_progress|completed/`progress_percent` từng milestone do backend tính trên task hiển thị trong milestone), files/approvals/history qua endpoint riêng; approvals KHÔNG có hạn (due date); history là feed compose tại read (comment/approval_requested/approval_responded/invoice_issued/invoice_paid, `occurred_at` + actor) — mọi sự kiện đều là phía khách được phép xem. KHÔNG có entity deliverable riêng → "Sản phẩm bàn giao" ánh xạ từ approval requests (việc agency gửi khách duyệt chính là sản phẩm bàn giao trong hệ thống): pending → "Chờ bạn duyệt" (cam), changes_requested → "Agency đang làm" (xanh dương — agency sửa lại theo góp ý), approved → "Đã duyệt" (xanh lá); trạng thái "Chờ bạn gửi" KHÔNG có nguồn dữ liệu nên không dùng. Tài chính dự án: payload dự án không có khối tài chính → suy ra thật từ `GET /api/portal/invoices` (danh sách hóa đơn của chính khách, kèm project{id,name}/total/paid_total/balance_due/derived status): chỉ cộng hóa đơn của đúng dự án này với derived status sent/overdue/paid (đã phát hành; draft/cancelled loại ra), tối đa 100 hóa đơn đầu như trang danh sách hóa đơn; payload không có currency → USD theo quy ước Portal hiện tại. Cấu trúc mới: breadcrumb "Dự án / {tên}" ("Dự án" trỏ về Tổng quan `/portal` — chưa có trang danh sách dự án, giả định này đã ghi trong code), card header (tên + StatusDot + mô tả + khoảng ngày) với thanh giai đoạn: mỗi milestone một cột riêng (thanh tiến độ của chính milestone + tên đánh số + dòng trạng thái/hạn; milestone hiện tại tô brand) — tiến độ CHỈ thể hiện ở đây; bỏ hàng 4 thẻ số + vòng tròn % + card Tasks (payload vẫn trả tasks `client_visible` nhưng trang KHÔNG render task ở bất cứ đâu, không cảnh báo trễ task). Tab đặt ngay dưới card header: Tổng quan · Sản phẩm bàn giao · Duyệt (badge số pending thật) · Tài liệu · Lịch sử; tab đọc/ghi tham số `?tab=` và nút "Xem và duyệt" ở trang Tổng quan (Phần 2) đã trỏ thẳng `?tab=approvals`. Tab Discussion: ẨN khỏi trang này (gỡ tab + phần render + fetch comments + form bình luận khỏi page; backend PortalCommentController/ProjectPortalCommentController + endpoint comments giữ nguyên — sự kiện comment vẫn xuất hiện trong feed Lịch sử vì đó là dữ liệu history do backend compose, không phải tab trao đổi). Tab Tổng quan: khối "Chờ bạn duyệt" ghim trên cùng, nền cam rất nhạt + viền cam (ngoại lệ viền màu DUY NHẤT toàn Portal, có comment trong code; không hiện hạn vì approvals không có due date), khối "Sản phẩm bàn giao" theo ánh xạ trên, "Cập nhật từ agency" là history thật nhóm theo tuần (thứ 2 – chủ nhật, tối đa 8 sự kiện gần nhất; bản đầy đủ ở tab Lịch sử); cột phụ: "Mốc sắp tới" (milestone chưa xong gần nhất theo thứ tự due_date, kèm số ngày còn lại/đã quá hạn tính theo ngày thật), "Tài chính dự án" (chỉ hiện khi dự án có hóa đơn đã phát hành; không có thì ẩn thẻ — không lấy số cấp agency), "Tài liệu" (4 tệp mới nhất + nút tải lên dùng chung cơ chế upload của tab Tài liệu; empty state đúng câu brief của chủ dự án). Các tab Duyệt/Tài liệu/Lịch sử giữ nguyên chức năng + dữ liệu, chỉ thay da (PortalCard/StatusDot, bỏ emerald/glow/nhãn IN HOA; nút duyệt chính về màu brand, nút yêu cầu thay đổi giữ danger-soft). THIẾU DỮ LIỆU: khối người phụ trách ở card header KHÔNG dựng (như Phần 2 — `PortalProjectResource` không serialize `project_manager`; đề xuất để Phần 4). Thêm 23 khóa `Portal.detail.*` (EN + VI, parity 1149 → 1172). Skeleton là bản sao hình học của khung mới; responsive: hàng tab cuộn ngang, cột phụ dồn xuống dưới `lg`.
- Tiến độ Phần 4 (2026-12-09): Đề xuất dữ liệu 8 mục đã trình chủ dự án (văn bản đề xuất lưu trong thư mục goal); Chủ dự án duyệt triển khai mục 1 (logo + màu brand agency), mục 2 (người phụ trách), mục 4 (hạn hoá đơn kế tiếp + currency cho dashboard) và mục 5 với phương án % milestone do PM đặt tay — cả bốn mục đang triển khai ở BE-021 trên cùng branch này (xem entry BE-021 bên dưới, DEC-039). Mục 3 (hạn cho việc chờ duyệt) duyệt về hướng nhưng làm sau; mục 6 (bảng cập nhật tuần do agency viết tay) và mục 7 (phân quyền xem tài chính phía khách — `memberships.can_view_finance`) hoãn; mục 8 (luồng khách gửi sản phẩm/nghiệm thu ngược) ngoài đợt này. Ghi chú theo brief Phần 4: khối tài chính phía khách hiện hiện với mọi tài khoản Portal của khách (hệ thống chưa có phân quyền phía khách) cho tới khi mục 7 được duyệt triển khai.
- Nghiệm thu: Chủ dự án duyệt ĐẠT toàn bộ đợt FE-038 (Phần 1–4) ngày 2026-12-09 — chờ merge PR của branch. Chủ dự án cũng ghi nhận mong muốn bổ sung icon cho các thẻ báo cáo/số liệu ở bản cập nhật sau (xem FE-039).

## BE-021 — Dữ liệu Portal cho FE-038 Phần 4 (thương hiệu agency, người phụ trách, hạn hoá đơn + currency, % milestone do PM đặt)
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: fe/FE-038-portal-redesign (chung nhánh với FE-038) · PR: —
- Blocked by: —
- Nguồn: Đề xuất dữ liệu Phần 4 của FE-038 được chủ dự án duyệt ngày 2026-12-09 (DEC-039): mục 1, 2, 4 duyệt triển khai; mục 5 chọn phương án % do PM đặt tay thay vì trọng số milestone; mục 3 duyệt về hướng nhưng làm sau; mục 6, 7 hoãn; mục 8 ngoài đợt.
- Phạm vi: (A) Thương hiệu agency — migration `agencies` thêm `logo_path` VARCHAR(255) nullable + `brand_color` CHAR(7) nullable; PATCH settings nhận `brand_color` (validate regex `^#[0-9A-Fa-f]{6}$`, gửi null/rỗng = xoá về mặc định); logo theo đúng khuôn payment QR (store riêng `AgencyLogoStore`, POST/DELETE `/agencies/current/logo` — upload png/jpg/jpeg/webp tối đa 5120KB vào private disk `agency-{id}/logo/{uuid}.{ext}`, xoá idempotent, ghi sau quyền `agencies.settings.manage`, đọc mở cho staff đang hoạt động; `logo_path` không serialize thô); Portal session payload (login/select/switch/me) thêm `brand_color` + `has_logo`; `GET /portal/agency-logo` stream logo của agency từ token (404 khi chưa có); FE Portal suy biến `--brand`/`--brand-hover`/`--brand-tint` từ `brand_color` bằng hàm tiện ích có test (`lib/portal-auth/brand.ts`) và header hiện logo qua BFF `/api/portal/agency-logo` (lỗi tải ảnh thì quay về ô chữ cái đầu); FE Settings thêm trường màu brand (input màu + ô hex) và khối tải logo mirror khối payment QR. (B) Người phụ trách — `PortalProjectResource` serialize `project_manager {id, name}` (lưu ý: `projects.project_manager_id` là khoá ngoại tới `users.id` nên id là user id, phía Portal chỉ hiển thị tên; null khi dự án chưa gán); FE hiện khối người phụ trách ở card header trang Chi tiết dự án (avatar chữ cái đầu + tên + nhãn vai trò qua i18n, không nút nhắn tin) và dòng "Phụ trách: {tên}" trên thẻ dự án ở trang Tổng quan — chỉ khi có dữ liệu; thẻ contact đơn ở cột phụ Tổng quan KHÔNG dựng vì nhiều dự án có thể khác người phụ trách, một thẻ đơn không ánh xạ trung thực được. (C) Dashboard Portal — `unpaid_invoices` thêm `next_due_date` (due_date sớm nhất trong các hoá đơn còn mở của chính khách; null khi không có) + `currency` (base_currency của agency từ token); FE thẻ Hoá đơn ở Tổng quan hiện thêm hạn khi có và định dạng tiền theo currency payload (bỏ giả định USD riêng cho thẻ này; nơi khác giữ nguyên). (D) % milestone do PM đặt — migration `milestones` thêm `manual_progress_percent` TINYINT UNSIGNED nullable; Portal milestone `progress_percent` = `manual_progress_percent ?? % tính hiện tại`; staff tạo/sửa milestone nhận field (validate 0–100, nullable), resource staff phơi field thô nhưng `progress_percent` phía staff giữ nguyên tính từ task; form milestone Workspace thêm ô nhập % tay tuỳ chọn qua i18n (để trống = tự tính); field trống thì cách tính hiện tại không đổi.
- Acceptance Criteria: PHPUnit full suite PASS kèm test mới cho cả 4 mục (brand_color lưu/xoá/422 sai định dạng; logo upload/xoá/quyền/Portal stream đúng tenant + 404; session payload có brand_color/has_logo; project_manager có gán/chưa gán; next_due_date + currency; manual progress thắng tính tự động ở Portal, staff lưu được, ngoài 0–100 → 422); tsc + Vitest + next build PASS; parity messages EN/VI; byte-check đạt chuẩn.
- Kiểm chứng (2026-12-09): PHPUnit full suite 326 test / 1950 assertion PASS (13 test mới: `AgencyBrandingTest` + `Be021PortalDataTest`); Pint PASS trên các file backend đã chạm; tsc PASS; Vitest 73/73 trên 9 file (67 cũ + 6 test brand mới); next build PASS; parity 1172 → 1191 = 1191; i18n dangling scan sạch ngoài 3 false positive đã biết (`Portal.language`, `Portal.profile`, `Portal.switchLanguage`).
- Nghiệm thu: Chủ dự án duyệt ĐẠT cùng đợt FE-038 ngày 2026-12-09 — chờ merge PR của branch.

---
## FE-039 — Bổ sung icon cho các thẻ báo cáo / số liệu
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fe/FE-039-portal-card-icons · PR: —
- Blocked by: —
- Nguồn: Chủ dự án yêu cầu ngày 2026-12-09 khi nghiệm thu FE-038: "Ở các thẻ báo cáo hay số liệu nếu có thể thêm icon cho sinh động thì càng tốt, thêm vào cập nhật sau" — việc trang trí, làm ở bản cập nhật sau, không chặn merge FE-038.
- Phạm vi: rà soát các thẻ mang số liệu/báo cáo ở Portal (thẻ việc cần xử lý, thẻ dự án, khối tài chính, mốc sắp tới ở Tổng quan + Chi tiết dự án) và thêm icon dẫn đầu nhất quán theo hệ icon hiện có của dự án (ô icon nền tint mềm theo tông ngữ nghĩa của thẻ, khớp tinh thần thẻ số liệu Dashboard của Workspace ở §17); cân nhắc mở rộng sang Dashboard Workspace nếu chủ dự án muốn khi bắt đầu. Giữ nguyên bố cục, số liệu và hành vi hiện tại — chỉ thêm icon; mọi nhãn mới (nếu có) qua i18n EN + VI.
- Acceptance Criteria: Chủ dự án duyệt bằng mắt trên Portal; tsc + Vitest + next build PASS; parity messages EN/VI giữ nguyên hoặc tăng đều hai phía.
- Đã triển khai (2026-12-09, chờ Muse gate + chủ dự án duyệt bằng mắt): component dùng chung mới `components/portal/CardIcon.tsx` — ô vuông bo góc nền tint mềm, icon theo tông ngữ nghĩa cùng hệ với `StatusDot` (action cam / progress xanh dương / done xanh lá / idle xám, thêm brand theo biến `--brand`/`--brand-tint` của agency đang xem); hai cỡ: md (ô 40px, icon 20px) cho thẻ hành động chính, sm (ô 32px, icon 16px) cạnh tiêu đề các khối cột phụ. Vị trí đã thêm: Tổng quan — thẻ "Chờ bạn duyệt" (`check-square`, action), thẻ Hóa đơn (`receipt`, action khi còn nợ / done khi đã thanh toán đủ), thẻ "Mọi thứ đang đúng tiến độ" (`check`, done), tiêu đề "Cập nhật gần đây" (`clock`, progress, cỡ sm); Chi tiết dự án — khối ghim "Chờ bạn duyệt" (`check-square`, action; giữ nguyên nền/viền cam), cột phụ "Mốc sắp tới" (`flag`, progress, sm), "Tài chính dự án" (`wallet`, brand, sm), "Tài liệu" (`folder`, idle, sm). Skeleton thẻ hành động ở Tổng quan có thêm ô icon giữ chỗ tương ứng. Icon mới thêm vào `components/shell/Icon.tsx`: `clock`, `flag`, `folder`, `wallet` (path Lucide, cùng khuôn stroke của file); `check-square`, `receipt`, `check` dùng lại icon sẵn có. KHÔNG thêm icon vào: thẻ dự án ở Tổng quan (đã có PhaseBar + StatusDot, thêm icon sẽ rối), hàng số liệu đã trả/còn lại trong khối Tài chính (đã có icon đầu khối + thanh tiến độ + con số lớn), tiêu đề "Sản phẩm bàn giao" / "Cập nhật từ agency" ở cột chính trang Chi tiết (ngoài phạm vi đã chốt của task). Không thêm khóa i18n nào (parity giữ 1191 = 1191); không đổi bố cục, số liệu hay hành vi.
- Nghiệm thu: Chủ dự án duyệt ĐẠT ngày 2026-12-09 — chờ merge PR của branch.

---
## FE-036 — Trau chuốt giao diện Workspace theo ngôn ngữ thiết kế Mẫu B (DEC-038)
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: feat/FE-036-workspace-visual-refresh · PR: —
- Blocked by: —
- Nguồn: Nhận xét của đồng nghiệp cấp trên sau demo (UI giống "bài tập lớn", chưa đủ chuyên nghiệp cho hồ sơ/Live Demo); Chủ dự án chốt trau chuốt ngay sau MVP và chốt Mẫu B "Sáng hiện đại" ngày 2026-12-07 (DEC-038). Audit: tài liệu audit giao diện Workspace trong thư mục goal. Chủ dự án giao trực tiếp cho Muse làm tiên phong (ngoại lệ phân vai FE) vì các phiên FE trước hay làm lệch yêu cầu giao diện; OpenCode giữ vai QA review, chủ dự án nghiệm thu bằng mắt + merge.
- Phạm vi (theo đợt, mỗi đợt một PR): Đợt 0 — giấy tờ: DEC-038, entry này, `docs/UI_GUIDELINES.md` §17 (chuẩn ngôn ngữ thiết kế mới). Đợt 1 — token + khung: `globals.css` theo Mẫu B (nền `#F8FAFC`, sidebar sáng, thang bóng đổ mềm), Sidebar sáng có nhãn nhóm + thẻ user ở chân + full-height, Topbar trắng + vạch xám dọc mờ tại giao điểm với sidebar, nền vùng nội dung trong AppShell. Đợt 2 — component dùng chung: card không viền + bóng theo tầng, nút/input/bảng/chip theo chuẩn §17. Đợt 3 — màn hình mặt tiền: đăng nhập chia đôi (khối thương hiệu + form, tông sáng, lớp nền riêng sẵn cho hiệu ứng động sau này), Dashboard/Overview với thẻ số liệu kiểu Salesly. Đợt 4 — quét toàn bộ trang Workspace còn lại theo khuôn + tổng duyệt. KHÔNG đụng Portal, Super Admin, cấu trúc điều hướng/route, nghiệp vụ.
- Acceptance Criteria: mỗi đợt — tsc + Vitest + build PASS, parity messages EN/VI giữ nguyên (khóa mới phải thêm đủ hai ngôn ngữ), byte-check các file giấy tờ đạt chuẩn; nghiệm thu bằng mắt của chủ dự án trên bản demo chạy từ branch này: sidebar sáng full-height có nhãn nhóm + thẻ user, vạch giao mờ, card không viền tách bằng bóng mềm, đúng legend màu production của Mẫu B.
- Handoff: Muse triển khai từng đợt và đẩy branch; demo nghiệm thu chạy ngay trên branch này, không chờ merge; thứ tự merge: sau khi release 1.1.0 merge trước, branch này rebase lên main mới rồi mới mở các PR.
- Tiến độ: Đợt 0 + Đợt 1 xong, chủ dự án nghiệm thu khung ĐẠT ngày 2026-12-08. Đợt 2 xong ngày 2026-12-08 (chờ gate): component dùng chung trong `components/ui/` theo §17 — DataTable/DataTableSkeleton bỏ viền bao, bề mặt trắng `rounded-card` + `shadow-soft`, header nền slate-50/60, hàng chia hairline slate-100, hover slate-50; ActionMenu panel `rounded-xl` + `shadow-soft-lg`, item hover slate-100/70; ConfirmDialog bỏ viền, `rounded-card` + `shadow-soft-lg`, nút Huỷ chuyển nền secondary không viền, nút xác nhận `rounded-lg`; Select panel bỏ viền + `shadow-soft-lg`, trigger giữ viền với `rounded-lg` và focus ring violet `ring-primary/30`, option highlight violet nhạt `bg-primary/10`; Pagination bỏ viền nút, nền trắng + `shadow-soft-sm`, trang active nền primary; Forbidden card `rounded-card` + `shadow-soft`; SkeletonCard khớp khung card mới (khối Skeleton giữ `bg-muted` = slate-100, khớp nền mới). PasswordInput và Avatar không đổi (PasswordInput không tự định kiểu viền/radius — class do trang truyền vào, thuộc Đợt 4; Avatar không có ring/viền). Các component này cũng lan sang Super Admin (ConfirmDialog, DataTable, Pagination, Skeleton, PasswordInput, Select) vì dùng chung `components/ui/`.
- Tiến độ Đợt 3 (2026-12-08, chờ gate): màn hình mặt tiền — trang đăng nhập staff chuyển bố cục chia đôi theo §17 (cột thương hiệu gradient violet rất nhạt: logo + tiêu đề + 3 điểm tính năng với icon trong ô trắng + thẻ số liệu xem trước ghi rõ "Workspace preview" ở chân cột; cột form trắng bên phải; lớp nền trang trí tuyệt đối riêng phía sau, drift rất chậm và tắt dưới `prefers-reduced-motion`; mobile thu cột thương hiệu thành dải logo + tiêu đề phía trên form; LoginForm giữ nguyên 100% logic); Dashboard/Overview: thẻ số liệu kiểu Salesly (icon vòng tròn tint mềm theo chỉ số, số 28px semibold, chip delta kèm mũi tên chỉ hướng + dòng phụ "so với tháng trước" — chỉ hai chỉ số payload thật có delta mới hiện chip: `sales.new_leads_delta_percent`, `finance.collected_delta_percent`), hai thẻ quá hạn của section Projects và thẻ Personal chuyển về cùng component StatCard, biểu đồ cột finance giữ nguyên dữ liệu/logic chỉ trình bày lại tông violet (cột bo góc trên), card toàn trang trắng `rounded-card` + `shadow-soft` không viền, tiêu đề trang 20px semibold, skeleton thẻ số liệu đồng bộ hình học mới. Thêm 13 khóa i18n (12 khóa `Auth.login.brand.*`, 1 khóa `Analytics.comparison.vsLastMonth`) đủ EN + VI, parity 1127 = 1127.
- Vòng sửa theo nghiệm thu Đợt 3 (2026-12-08): Chủ dự án đánh giá "gần đạt" và yêu cầu **mọi ô input và select box nền trắng**. Đã chuẩn hoá toàn bộ bề mặt Workspace staff: hằng `inputCls` và các ô nhập inline (input/textarea/select native) chuyển `bg-background` → `bg-white` ở 20 file trang (19 trang trong `(app)` và trang accept-invitation của staff) cùng `components/invoices/InvoiceForm.tsx`; `Select` dùng chung: trigger và ô search trong panel → `bg-white` (panel giữ trắng); `LoginForm` (email + PasswordInput): `bg-background` → `bg-white`; ô slug read-only ở Settings bỏ override `bg-muted` để nhận nền trắng (giữ readOnly, không đổi hành vi). Chuẩn "ô nhập liệu nền trắng" đã bổ sung vào `docs/UI_GUIDELINES.md` §17. Select dùng chung nên Super Admin cũng nhận thay đổi trigger/search trắng; Portal không đụng.
- Tiến độ Đợt 4 (2026-12-08, chờ gate): xử lý toàn bộ điểm còn lại từ nghiệm thu Đợt 2+3. (A) **Lỗi overlay đăng nhập trên mobile:** nguyên nhân là lớp nền trang trí của trang login (hai khối blur lớn, có animation drift) tràn qua khỏi vùng cắt `overflow-hidden` trên trình duyệt di động và vẽ chồng lên dải thương hiệu/form — đã ẩn hẳn lớp trang trí dưới breakpoint `lg` (desktop giữ nguyên bản đã ĐẠT), cột thương hiệu mobile là khối tĩnh xếp dọc phía trên form, thẻ xem trước chỉ tồn tại ở cột desktop. (B) **Quét card/bảng cấp trang toàn Workspace:** mọi card/section/bảng tự dựng trong `(app)/**` chuyển về bề mặt trắng `rounded-card` + `shadow-soft` không viền bao (56 vị trí bọc card theo mẫu grep trước đợt → 0); bảng tự dựng (Reports cả 3 tab — tab Doanh thu là bảng tay đã xử lý triệt để: header `bg-slate-50/60`, divide slate-100; Invoices danh sách + chi tiết) theo cùng ngôn ngữ DataTable; banner cảnh báo bỏ viền màu, giữ nền tint; panel thông báo của NotificationBell và hai dropdown trong Sidebar/AgencySwitcher bỏ viền + `shadow-soft-lg`; skeleton cấp trang đồng bộ hình học bề mặt mới. Giữ nguyên theo chủ đích: viền dashed của trạng thái trống và dropzone kéo-thả (chỉ dấu chức năng), nút phụ/nút Huỷ dạng outline, nút nguy hiểm giữ viền đỏ theo §7, underline của tab đang chọn. (C) **Input đồng bộ với bảng:** bỏ `shadow-sm` khỏi trigger Select và hai ô của LoginForm (các `inputCls`/ô inline vốn không có shadow); chuẩn thống nhất: nền trắng, không shadow, viền hairline `border-border`/`border-input` (≈ slate-200) như hairline của bảng. Ngoại lệ mới theo chủ dự án: ô chỉ đọc cố định (slug ở Settings, email ở Profile) khôi phục nền `bg-muted` qua hằng `readOnlyCls` riêng; §17 đã cập nhật (ô nhập không shadow + ngoại lệ chỉ đọc + chip không viền + vùng nội dung full-width). (D) **Full-width:** AppShell bỏ `mx-auto max-w-7xl` ở khung nội dung, padding ngang tăng tới `2xl:px-12` — danh sách/bảng/dashboard/reports giãn hết chiều rộng; các trang giữ cap cục bộ nhưng **căn trái**: Settings (3xl/5xl), Profile (2xl), form Payment details (2xl, vốn đã căn trái); còn lại không cap. (E) **Chip/badge bỏ viền:** `lib/status-colors.ts` gỡ toàn bộ class border khỏi bảng tông trạng thái + ưu tiên và khỏi fallback (còn 0 class border), gỡ `border` khỏi vỏ chip ở mọi điểm gọi (31 vị trí theo mẫu grep trước đợt → 0), gồm chip trạng thái phê duyệt nội bộ ở chi tiết dự án, chip hiển thị-cho-khách, chip quá hạn ở Reports và chip đếm trung tính (chuyển `bg-secondary`). Màu ngữ nghĩa giữ nguyên. Lan sang Super Admin: chỉ qua `Select` dùng chung (bỏ shadow ở trigger) như các đợt trước; Portal không đụng. Không thêm khóa i18n (parity giữ 1127 = 1127), không đổi logic/API.
- Tiến độ QA-015 follow-up F1–F4 (2026-12-09, theo quyết định chủ dự án, chờ gate): (F1) nhãn thẻ số liệu Dashboard bỏ `truncate`, chuyển `line-clamp-2` + `min-h-10`/`leading-5` để nhãn xuống tối đa 2 dòng và mọi thẻ trong hàng có khối nhãn cao bằng nhau, hàng số liệu thẳng hàng; skeleton thẻ giữ nguyên vì hàng đầu vốn cao 40px theo icon. (F2) chuẩn hoá toàn bộ tiêu đề trang `(app)/**` về §17 `text-xl font-semibold`: 30 vị trí `text-2xl font-bold` trên `<h1>` + 1 biến thể `text-2xl font-semibold` ở Profile; giữ nguyên 1 vị trí `text-2xl font-bold` ở Reports vì đó là số liệu tiền trong thẻ (không phải tiêu đề). (F3) ghim nền trắng cho bề mặt bị token nền mới làm ngả xám: 5 input + 1 panel thống kê ở Super Admin, 2 input form đăng nhập Super Admin, 6 form modal trong Workspace (Projects ×4, Team teams/invitations) và 1 nút phụ ở Invoices; nền trang/shell giữ nguyên `#F8FAFC`. (F4) đồng bộ chip/badge toàn hệ thống về không viền + tint mềm + chữ màu: gỡ `border` khỏi vỏ chip trạng thái ở Portal (Invoices list/detail, Overview, Project detail — trạng thái dự án/cột mốc/task/phê duyệt) và Super Admin (danh sách + chi tiết agency), gỡ viền tông màu khỏi các badge trang trí Portal (header, overview, landing); giữ nguyên border ở các control tương tác (nút lọc hoá đơn Portal, nút CTA landing, vòng chứa control ở PortalHeader) và chấm trạng thái cột mốc `border-2` vì là đồ hình, không phải chip. Không thêm khóa i18n (parity giữ 1127 = 1127), không đổi logic/API.

---
## FIX-083 — Tem phiên bản build web + script nghiệm thu một lệnh (chống phục vụ bản cũ)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fix/FIX-083-build-stamp · PR: —
- Blocked by: —
- Nguồn: Chủ dự án yêu cầu khắc phục triệt để (2026-12-08) sau hai ca nghiệm thu tốn thời gian vì không phân định được bản web đang chạy là bản nào: clone Windows thiếu file `.env` ở thư mục gốc nên web rơi về dev; và image web không được build lại sau pull nên container cứ phục vụ bản cũ qua nhiều lần "build lại".
- Phạm vi: (1) `apps/web/Dockerfile`: stage builder nhận `ARG BUILD_SHA`/`BUILD_TIME` và ghi tem `public/build-info.json` (`{sha, builtAt}`) trước khi build — bản prod phục vụ tem tại `/build-info.json`; `apps/web/.gitignore` bỏ qua file tem sinh tại local. (2) `docker-compose.yml`: service web truyền hai build arg từ biến môi trường (mặc định `unknown`/rỗng). (3) Script một lệnh `scripts/web-prod.ps1` (Windows) + `scripts/web-prod.sh` (Ubuntu/Linux): tự ghim `WEB_MODE=prod` vào `.env` gốc nếu thiếu → pull nhánh hiện tại → build kèm tem commit HEAD → `up -d web` → đọc tem đối chiếu commit, khớp mới báo sẵn sàng. (4) `docs/LOCAL_RUN_GUIDE.md`: trỏ A1/B1 sang script, bổ sung cách kiểm tra tem vào C3 và ca thiếu file `.env` gốc; bản sao trong goal đồng bộ y hệt. (5) CHANGELOG [Unreleased].
- Acceptance Criteria: cơ chế tem chứng minh được không cần Docker — build local với `public/build-info.json` có sẵn rồi `pnpm start` phục vụ đúng nội dung tem tại `/build-info.json`; hai script qua kiểm tra cú pháp (bash -n; PowerShell rà soát tay nếu máy không có pwsh) và rà logic đối chiếu; tsc/vitest/next build không hồi quy; byte-check các file đã chạm (UTF-8 hợp lệ, không U+FFFD, marker không tăng baseline TASK 4 / CHANGELOG 1 / LOCAL_RUN_GUIDE 0).
- Handoff: Chủ dự án chạy thử script ở cả hai máy khi nghiệm thu đợt gần nhất; task giữ IN_PROGRESS tới khi đóng gói release.

---

## FIX-082 — Dockerfile web đa tầng (Lát 4, hạng mục cuối)
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fix/FIX-082-dockerfile-multistage-web · PR: —
- Blocked by: —
- Nguồn: Kế hoạch Lát 4 được chủ dự án duyệt theo đề xuất ngày 2026-12-02 (DEC-037). Dockerfile web hiện chỉ là runtime shell — app cài/build trong container lúc khởi động từ source bind-mounted, nên nghiệm thu phải xoá `.next` và chờ build.
- Phạm vi: (1) `apps/web/Dockerfile` đa tầng base → deps → builder → runner (Node 20 LTS, pnpm@10.0.0): bản build prod nhúng sẵn trong image tại `/srv/brewbase-web` (chỉ `.next` + `public` + dependencies production); `apps/web/.dockerignore` mới (node_modules, .next, .env*). (2) `docker-compose.yml`: lệnh web ở prod chuyển sang `pnpm --dir /srv/brewbase-web start`, có đường lui về build-lúc-khởi-động nếu image cũ không có bản build sẵn; dev mode giữ nguyên (`pnpm install && pnpm dev` từ source bind-mounted); không đổi cổng, không đụng service api. (3) `docs/LOCAL_RUN_GUIDE.md` viết lại các bước nghiệm thu/khởi động/xử lý sự cố theo luồng mới (A1/B1 dùng `up -d --build web`, C1/C3, D1), khung theo hệ điều hành giữ nguyên; bản sao trong goal đồng bộ y hệt.
- Acceptance Criteria: `docker build` thành công cả hai target (dev/prod) nếu Docker có sẵn; nếu không, build local `pnpm build` + mô phỏng đúng bố cục runner (prod install + `.next` + `public`) rồi `pnpm start` phục vụ được trang; dev mode hot reload từ bind mount giữ nguyên hoặc ghi rõ chưa kiểm chứng được; byte-check TASK/CHANGELOG/LOCAL_RUN_GUIDE (UTF-8 hợp lệ, không U+FFFD, số marker không tăng baseline 4/1/0).
- Handoff: Chủ dự án nghiệm thu lại luồng chạy local trên cả hai máy sau khi merge (đây là hạng mục cuối Lát 4, làm cuối lát đúng kế hoạch); task giữ IN_PROGRESS tới khi đóng gói release.

---

## BE-020 — Lát 4 (backend): gói nhất quán hoá — resend lời mời theo kind, gộp logic quá hạn, thống nhất cơ sở đếm Analytics
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: be/BE-020-slice4-consistency · PR: —
- Blocked by: —
- Nguồn: Kế hoạch Lát 4 được chủ dự án duyệt theo đề xuất ngày 2026-12-02 (DEC-037). Lát dọn nợ kỹ thuật, không thêm chức năng mới.
- Phạm vi: (1) Link resend lời mời dựng theo `kind` của invitation — client về `/portal/accept-invitation` như đường tạo trong `ClientPortalAccountController`, staff giữ `/accept-invitation`; trước đây `InvitationController::sendMail` luôn dựng link staff kể cả cho lời mời client; kèm test hồi quy cho cả hai kind. (2) Gộp điều kiện hoá đơn quá hạn suy ra (lưu `sent` + `due_date` trước ngày workspace hiện tại + còn dư nợ theo tổng thanh toán) đang viết trùng ở `InvoiceController` và `PortalInvoiceController` thành scope dùng chung `Invoice::scopeWhereDerivedOverdue`; hành vi API giữ nguyên. (3) Thống nhất cơ sở đếm `mine` của Analytics (`AnalyticsController::projectsSection`) về `Project::scopeVisibleTo` — member HOẶC có task được giao — thay cơ sở chỉ-membership; trường `scope` giữ nguyên ngữ nghĩa; test cũ mã hoá cơ sở membership được cập nhật sang cơ sở mới kèm ca dự án chỉ-được-giao-task.
- Acceptance Criteria: PHPUnit PASS trên SQLite VÀ MySQL 8 (test mới: resend staff ra link `/accept-invitation`, resend client ra link `/portal/accept-invitation`; Team Member có task được giao ở dự án không thuộc membership thì dự án đó được đếm trong section `mine`); toàn bộ test hoá đơn staff + Portal không hồi quy; Pint PASS trên file đã chạm; byte-check TASK/CHANGELOG/DECISIONS (UTF-8 hợp lệ, không U+FFFD, số marker không tăng baseline 4/1/0).
- Handoff: QA-014 review độc lập sau khi PR mở; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS tới khi đóng gói release.

---

## QA-014 — QA review BE-020 (Lát 4: gói nhất quán backend)
- Assignee: OpenCode · Level: L1 · Status: DONE
- Branch: — · PR: —
- Blocked by: BE-020
- Phạm vi: Review độc lập PR của BE-020 theo DEC-037 — kiểm chứng: resend hai kind ra đúng link chấp nhận (kể cả thử chấp nhận thật bằng link resend của lời mời client); lọc `overdue` ở staff và Portal cho kết quả khớp nhau trên cùng dữ liệu (gồm ca trả một phần, trả đủ nhưng trạng thái lưu còn `sent`); section `projects` của Analytics với Team Member chỉ-được-giao-task khớp danh sách dự án họ nhìn thấy; suite chạy trên SQLite và MySQL 8.
- Acceptance Criteria: Báo cáo PASS/FAIL kèm bằng chứng file/dòng cho từng điểm; không tự sửa code BE.
QA đã thực hiện và PASS — trạng thái cập nhật tại đóng gói release 1.1.0.

---

## FIX-080 — Gộp khối render nội dung thông báo (chuông Topbar + trang danh sách)
- Assignee: Frontend (phiên FIX-080) · Level: L1 · Status: DONE
- Branch: fix/FIX-080-notification-renderer · PR: —
- Blocked by: —
- Nguồn: Kế hoạch Lát 4 (DEC-037) — nợ kỹ thuật ghi nhận từ Nhóm 6: khối render nội dung thông báo (switch theo `type`) đang viết trùng ở `components/shell/NotificationBell.tsx` và trang `/notifications`.
- Phạm vi: Trích khối render thành component/helper dùng chung, hai nơi cùng gọi; giao diện và hành vi giữ nguyên, không đổi khoá i18n (nếu buộc phải đổi thì báo chủ dự án trước).
- Progress: Đã trích `apps/web/src/components/notifications/NotificationContent.tsx` + helper `content.ts` (12 loại, khoá i18n giữ nguyên), hai bề mặt cùng gọi; thêm test đơn vị `content.test.ts`.
- Acceptance Criteria: tsc + build + Vitest PASS; hai bề mặt hiển thị thông báo giống hệt trước khi gộp ở cả EN và VI; parity messages giữ nguyên.
- Handoff: Muse rà soát branch trước; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.

---

## FIX-081 — TASK.md: đổi tên block BE-009 phần danh tính thành BE-009-DEC018 (hết trùng ID)
- Assignee: Muse · Level: L1 · Status: DONE
- Branch: be/BE-020-slice4-consistency · PR: —
- Blocked by: —
- Nguồn: Kế hoạch Lát 4 (DEC-037) — TASK.md còn đúng một ID trùng: `BE-009` cho cả Workflow & Notifications (BE-009 thật) và block tái cấu trúc danh tính DEC-018.
- Phạm vi: Đổi heading block danh tính thành `## BE-009-DEC018` kèm dòng ghi chú đổi tên ngay trong block; nội dung task giữ nguyên; kiểm tra các tham chiếu `BE-009` còn lại trong repo vẫn hợp lý. Phần đổi tên thực hiện ngay trong branch của BE-020; task đóng khi PR đó merge.
- Acceptance Criteria: `grep -c "^## BE-009 "` trên TASK.md == 1 (chỉ còn block Workflow); block BE-009-DEC018 có ghi chú đổi tên trỏ về DEC-018/DEC-037; byte-check TASK.md đạt chuẩn như các task khác.

---

## FIX-079 — Thang khoảng cách §16 v2 (tách ngang/dọc, siết mobile, cụm header chi tiết)
- Assignee: Frontend (phiên FIX-079, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-079-portal-spacing-v2 · PR: —
- Blocked by: —
- Nguồn: PR #175 (FIX-075–078) đã merge; Chủ dự án nghiệm thu bằng mắt chưa đạt hoàn toàn phần khoảng cách; Chủ dự án chốt thang v2 (2026-12-02): (1) mobile vẫn thưa; (2) §16 v1 dùng một số 24px mọi chiều, gutter ngang giữa các card kề nhau phải khác và nhỏ hơn nhịp dọc; (3) cụm header → nút Back → khối tiêu đề đang cách kiểu section, phải gần hơn.
- **Thang §16 v2 (chủ dự án chốt):** nhịp dọc giữa các section desktop **24px** / mobile **16px**; gutter ngang giữa các card kề nhau (tách riêng, khác + nhỏ hơn nhịp dọc) desktop **16px** / mobile **12px**; padding trong card desktop **24px** / mobile **16px**; cụm đầu trang chi tiết header → nút Back **16px** · nút Back → khối tiêu đề **12px** · trong khối tiêu đề (tiêu đề → mô tả → hàng meta) **4–8px**; khoảng cách giữa các hàng/dòng trong một card **12px**; bám lưới Tailwind 4/8, không số lẻ tự chế. **Sửa §16 tại chỗ** (không tạo section mới, không viết lại section khác), ghi "v2, chủ dự án chốt 2026-12-02 sau nghiệm thu PR #175".
- **Áp thang v2 các trang Portal đã chạm đợt UI 2:** `apps/web/src/app/[locale]/portal/page.tsx` (Tổng quan); `apps/web/src/app/[locale]/portal/projects/[projectId]/page.tsx` (chi tiết dự án: cụm header → Back 16 → tiêu đề 12; hàng 4 thẻ thống kê gutter ngang 16/12; nhịp dọc section 24/16); `apps/web/src/app/[locale]/portal/invoices/page.tsx` + `apps/web/src/app/[locale]/portal/invoices/[id]/page.tsx` (nhịp dọc 24/16, gutter ngang 16/12, padding card 24/16; trang detail cụm Back → tiêu đề 12); skeleton khớp cấu trúc + khoảng cách mới §9.
- **Cấm:** không đổi màu/viền/typography/nội dung — chỉ khoảng cách (margin/gap/padding/space); không đụng PortalHeader; không đổi hành vi FIX-072 (landing khách) / FIX-073-075 (Drawer) / FIX-076 (tab phẳng) / FIX-077 (vòng Progress); không đụng backend/API/middleware; không thêm dependency; không thêm/đổi khoá i18n.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS (53/53, 7 files); parity en == vi không đổi; không đổi khoá i18n; byte-check TASK/CHANGELOG/UI_GUIDELINES (UTF-8, không U+FFFD, số marker không tăng baseline 4/1/0, tránh viết hoa sai chính tả); `grep -c "^## FIX-079" TASK.md` == 1; **trình duyệt thật (prod build + API seed) đo px THẬT bảng số đo 1440px + 375px** cho chi tiết dự án (header→Back 16, Back→tiêu đề 12, gutter hàng 4 thẻ 16/12, nhịp dọc section 24/16) + Tổng quan + Hoá đơn list/detail (nhịp dọc 24/16, gutter ngang 16/12, padding card 24/16); **merge thử vào main hiện tại 0 conflict**. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự merge; commit + lệnh push cho chủ dự án; task giữ IN_PROGRESS.
- Handoff: Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS.

---

## FIX-075 — Drawer mobile Portal: Mẫu D (khối ngữ cảnh khách hàng + hồ sơ trong Drawer)
- Assignee: Frontend (phiên FIX-075-078, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-075-078-portal-ui-batch · PR: —
- Blocked by: —
- Nguồn: Đợt UI Portal 2 (FIX-075 + FIX-076 + FIX-077 + FIX-078), mẫu chủ dự án đã duyệt (Space `mau-mau-portal` / `mau-drawer-portal`, hex Tailwind production). Đợt UI v1 FIX-073 + FIX-074 đã merge PR #173; không tạo lại số FIX-073/FIX-074.
- File chính: `apps/web/src/components/portal/PortalHeader.tsx`.
- **Mẫu D:** đầu Drawer là khối ngữ cảnh khách hàng **emerald-600** (#059669, chữ trắng) chứa avatar + tên khách hàng; mục điều hướng có **icon từng mục**; trạng thái active dạng **pill emerald-50** (`bg-emerald-50 text-emerald-800`).
- **Hồ sơ dọn vào trong Drawer (mobile):** khối tài khoản (avatar + tên + email); mục **Hồ sơ** → `/portal/account`; dòng chuyển ngôn ngữ **EN/VI**; nút **Đăng xuất** kiểu nút nguy hiểm (nền đỏ nhạt + viền đỏ + chữ đỏ đậm, đúng quy ước danger §7); vẫn đi qua **ConfirmDialog dùng chung** (FE-032/FIX-070).
- **Header mobile gọn:** khi Drawer tồn tại, header mobile chỉ còn **logo Brewbase + nút hamburger** — bỏ nút avatar + nút cờ ngôn ngữ khỏi header ở bề ngang mobile. Desktop + trạng thái guest không đổi.
- Đóng Drawer khi: chọn một mục · bấm backdrop · bấm lại hamburger · bấm Escape. Nội dung trang **không dịch chuyển** (`createPortal(..., document.body)` + `fixed`, FIX-070/FIX-072). Bề rộng ~280px (tối đa `calc(100vw - 3rem)`), trượt 280ms, backdrop `slate-900/50`. Không đụng dropdown avatar desktop.
- Không đổi API/backend/middleware; không thêm dependency; không thêm/không đổi khoá i18n (dùng khoá hiện có `Shell.userMenu.profile`, `Common.language`, `Common.switchLanguage`, `Portal.header.signOut`, `Portal.nav.*`); parity en == vi giữ nguyên.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS (53/53, 7 files); parity 1100 = 1100; quét i18n NONE missing; byte-check; trình duyệt thật 375px + 1440px theo checklist đợt. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.
- Handoff: Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS.

---

## FIX-076 — Tab chi tiết dự án Portal: mẫu phẳng đã duyệt (Files / Discussion / Approvals / History)
- Assignee: Frontend (phiên FIX-075-078, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-075-078-portal-ui-batch · PR: —
- Blocked by: —
- Nguồn: Đợt UI Portal 2; mẫu tab phẳng chủ dự án đã duyệt. Phạm vi chỉ khu vực tab trang chi tiết dự án Portal.
- File chính: `apps/web/src/app/[locale]/portal/projects/[projectId]/page.tsx` (+ component tab dùng chung nếu có).
- **Tab đang chọn:** không còn nền bạc hà `emerald-100` — chữ **emerald-700** (#047857) + **gạch chân emerald-600** (#059669) trên nền trắng. Tab chưa chọn: chữ `slate-500`, hover `slate-700`.
- **Mỗi tab là một card trắng** `bg-white` + `border-slate-200` độc lập; chuyển tab không nạp lại trang; trạng thái rỗng rõ ràng từng tab.
  - **Files:** dropzone viền đứt **slate-300** (#CBD5E1) trên nền trắng, icon Upload **emerald-600**; trạng thái trống giữ nguyên vị trí; file rows hàng phẳng chia `border-slate-100`, icon theo loại (§12), tên + avatar người tải lên (§12).
  - **Discussion:** luồng bình luận hai phía §12 — hai tông nền mềm khác nhau cho hai phía; khối phản hồi kèm icon **Reply**; nút gửi icon **send** (§11).
  - **Approvals / History:** danh sách phẳng, ngăn bằng `border-slate-100`; mỗi mục tên + avatar người thực hiện (§12); phản hồi phê duyệt khối riêng icon **Reply** (§12).
- Không đổi API/backend; không thêm dependency; không thêm/không đổi khoá i18n.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS (53/53, 7 files); parity 1100 = 1100; quét i18n NONE missing; byte-check; trình duyệt thật bấm qua lại 4 tab không reload; không còn card lồng card; không hồi quy. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.
- Handoff: Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS.

---

## FIX-077 — Vòng Progress mobile: giảm cỡ một nấc, tăng độ dày nét vòng
- Assignee: Frontend (phiên FIX-075-078, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-075-078-portal-ui-batch · PR: —
- Blocked by: —
- Nguồn: Đợt UI Portal 2; góp ý nghiệm thu FIX-074 v1. File chính: trang chi tiết dự án Portal `apps/web/src/app/[locale]/portal/projects/[projectId]/page.tsx`; thẻ Tổng quan `apps/web/src/app/[locale]/portal/page.tsx`; vòng tiến độ dùng chung `apps/web/src/components/portal/PortalGlass.tsx` (`PortalProgressRing`).
- **Giảm kích thước một nấc** so với FIX-074 v1 (trước vòng chi tiết dự án mobile tối đa ~360px → nay tối đa **~300px**, vẫn full hàng trên mobile); **tăng độ dày nét vòng khoảng 1.5×** so với hiện tại (10 → 15; số % bên trong vẫn đọc rõ, không bị nét vòng lấn).
- Vòng Progress thẻ Tổng quan khi xếp full hàng trên mobile áp **cùng cỡ/nét mới**. **Desktop giữ nguyên** (~104px, nét như hiện tại — không đổi stroke desktop).
- Không đổi API/backend; không thêm dependency; không đổi khoá i18n.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS (53/53, 7 files); parity 1100 = 1100; quét i18n NONE missing; byte-check; kiểm tra bằng mắt trình duyệt thật 375px (vòng vừa mắt, không còn cảm giác quá khổ); không hồi quy. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.
- Handoff: Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS.

---

## FIX-078 — Quy định khoảng cách chung (§16) + áp dụng trên trang Portal
- Assignee: Frontend (phiên FIX-075-078, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-075-078-portal-ui-batch · PR: —
- Blocked by: —
- Nguồn: Đợt UI Portal 2; khắc phục nhịp dọc thưa/dày của ảnh nghiệm thu FIX-074 v1.
- **Định nghĩa §16 mới trong `docs/UI_GUIDELINES.md`** (thang bám Tailwind, đơn vị 4/8, không số lẻ tự chế; Chủ dự án có quyền chỉnh khi nghiệm thu): section chính `gap-6` (24px); card xếp chồng `gap-6`; padding trong card `p-6` desktop / `p-4` mobile; hàng nội dung trong card `gap-3`–`gap-4`; tiêu đề section → nội dung `mb-4`.
- **Áp dụng trong đợt trên trang Portal:** chi tiết dự án (hero → hàng số liệu → Milestones → Tasks → khu vực tab), Tổng quan, danh sách + chi tiết hoá đơn Portal; kiểm bằng mắt desktop 1440px + mobile 375px: nhịp dọc giữa các khối đều 24px; padding trong card đều 24px (mobile 16px). **Phạm vi chỉ trang Portal trong đợt này**; áp dụng toàn hệ thống (bề mặt nội bộ + Super Admin) là đợt riêng sau, ghi rõ trong §16.
- **Không phá quy ước hiện có**, nhất là §2 (nút full-width mobile căn giữa), §9 (skeleton bản sao hình học + timing + reduced-motion), §11 (icon dẫn đầu nút hành động + icon send), §12 (tên + avatar, hai phía hai tông, phản hồi khối riêng icon Reply, dropzone, một cấp viền §3), §15 (nút Back dạng chữ); các quy ước đó được restate lại trong §16. Skeleton khớp layout mới.
- Không đổi API/backend; không thêm dependency; không đổi khoá i18n; byte-check TASK/CHANGELOG/UI_GUIDELINES (UTF-8, không U+FFFD, số marker không tăng baseline 4/1/0); tránh viết hoa sai chính tả trong text mới.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS (53/53, 7 files); parity 1100 = 1100; quét i18n NONE missing; trình duyệt thật 1440px + 375px. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.
- Handoff: Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS.

---

## BE-019 — Lát 3 Portal (backend): PDF hoá đơn Portal + lọc trạng thái hoá đơn
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: be/BE-019-portal-slice3 · PR: —
- Blocked by: —
- Nguồn: Đề xuất Lát 3 được chủ dự án duyệt cả 5 điểm theo đề xuất ngày 2026-12-02 (DEC-036, `docs/PORTAL_COMPLETION_CONTRACT.md`). Phần thị giác của Lát 3 đã xong (FE-032/FE-034/FIX-072/FIX-073/FIX-074); task này là phần backend chức năng còn lại.
- Phạm vi: (1) Trích bộ dựng PDF của `InvoiceController::pdf` thành `App\Support\InvoicePdf` dùng chung — endpoint staff giữ nguyên hành vi từng byte; (2) route mới `GET /portal/invoices/{invoiceId}/pdf` trong nhóm route Portal (ability `portal` + tenant), tra hoá đơn qua scoped query ghim `client_id` của membership — hoá đơn khách khác/agency khác → 404; chỉ trạng thái suy ra `sent`/`overdue`/`paid` mới tải được, draft/cancelled của chính khách cũng 404 (D3); (3) `GET /portal/invoices?status=` bám ngữ nghĩa staff (overdue suy ra ở tầng query) cộng giá trị `unpaid` = trạng thái lưu `sent` (D4). Tìm kiếm dự án ở dashboard là việc FE thuần (payload dashboard đã trả đủ dự án) — KHÔNG đổi backend ở điểm này. Không migration, không khoá quyền mới.
- Acceptance Criteria: PHPUnit PASS trên SQLite VÀ MySQL 8 (test mới: tải PDF sent + paid của chính khách — 200, `application/pdf`, nội dung bắt đầu `%PDF`; draft + cancelled của chính khách → 404; hoá đơn khách khác → 404; token staff bị route Portal từ chối; agency không có QR vẫn tải được; lọc `overdue` tìm đúng hoá đơn suy ra, `unpaid` gồm sent + overdue mà không gồm paid/draft, `paid` khớp đúng); test PDF staff cũ không hồi quy; Pint PASS trên file đã chạm; byte-check TASK/CHANGELOG/DECISIONS (UTF-8 hợp lệ, không U+FFFD, số marker không tăng baseline 4/1/0).
- Handoff: QA-013 review độc lập sau khi PR mở; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS tới khi đóng gói release.

---

## QA-013 — QA review BE-019 (Lát 3 Portal: PDF + lọc trạng thái)
- Assignee: OpenCode · Level: L1 · Status: DONE
- Branch: — · PR: —
- Blocked by: BE-019
- Phạm vi: Review độc lập PR của BE-019 theo `docs/PORTAL_COMPLETION_CONTRACT.md` + DEC-036: chạy lại PHPUnit trên SQLite và MySQL 8; dò các biên — hoá đơn khách khác/agency khác qua route PDF, draft/cancelled của chính khách, token staff/app và token hết hạn trên route Portal, hoá đơn overdue suy ra với thanh toán một phần (vẫn overdue) và thanh toán đủ nhưng trạng thái lưu còn `sent` (không overdue), lọc `status=sent` có gồm hoá đơn overdue suy ra như staff hay không; đối chiếu PDF Portal và PDF staff cùng một hoá đơn phải cùng nội dung dựng (bộ dựng chung D1).
- Acceptance Criteria: Báo cáo QA ghi rõ PASS/FAIL kèm bằng chứng (số test hai DB, probe từng biên); finding mức blocking thì BE-019 sửa trước khi FE-035 bắt đầu.
QA đã thực hiện và PASS — trạng thái cập nhật tại đóng gói release 1.1.0.

---

## FE-035 — Lát 3 Portal (frontend): nút tải PDF + chip lọc hoá đơn + tìm kiếm dự án
- Assignee: Frontend (phiên FE, chủ dự án giao) · Level: L1 · Status: DONE
- Branch: fe/FE-035-portal-slice3 · PR: —
- Blocked by: —
- Progress: BE-019 đã merge lên `main` (PR #174); làm 3 mục trên bề mặt Portal: (1) nút Download PDF đầy đủ ở chi tiết + nút icon tải nhanh ở từng hàng danh sách (chỉ hoá đơn đã phát hành), BFF `GET /api/portal/invoices/{id}/pdf` proxy nhị phân giữ `Content-Disposition`, lỗi bản địa hoá tại chỗ; (2) hàng chip All · Unpaid · Overdue · Paid gọi `?status=` (Unpaid = stored `sent`, gồm overdue suy ra), đổi lọc tải lại danh sách; (3) ô tìm kiếm dự án ở Tổng quan lọc phía FE theo tên, không phân biệt dấu (helper FIX-068), trạng thái rỗng + nút xoá lọc. i18n EN+VI trong namespace `Portal`.
- Phạm vi: (1) Nút Download PDF (icon download, dạng nút đầy đủ) ở trang chi tiết hoá đơn Portal + nút icon tải nhanh ở từng hàng danh sách hoá đơn — chỉ hiện với hoá đơn đã phát hành (`sent`/`overdue`/`paid`); file đi qua BFF Portal giữ nguyên `Content-Disposition`. (2) Hàng chip lọc phía trên danh sách hoá đơn Portal: All · Unpaid · Overdue · Paid, gọi `GET /portal/invoices?status=`; đổi lọc về trang 1 (pattern phân trang chuẩn), khung/skeleton giữ nguyên §9. (3) Ô tìm kiếm phía trên mục Projects ở dashboard Portal: lọc theo tên dự án phía FE trên payload sẵn có, không phân biệt dấu tiếng Việt (helper chuẩn hoá như FIX-068), có trạng thái rỗng rõ ràng khi không khớp. i18n EN+VI đầy đủ cho mọi chuỗi mới.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS; parity en == vi (mọi khoá mới có đủ hai ngôn ngữ); quét i18n NONE missing; byte-check TASK/CHANGELOG; trình duyệt thật prod: khách tải PDF từ chi tiết + từ danh sách và mở được file đúng số hoá đơn; chip lọc đổi danh sách đúng trạng thái (kể cả Overdue suy ra nằm trong Unpaid); tìm kiếm dự án lọc ngay khi gõ, không khớp thì hiện trạng thái rỗng; không hồi quy các luồng Portal đã chốt (landing công khai, Drawer Mẫu D khi đợt UI gộp làm, đăng nhập/đăng xuất).

---

## FIX-073 — Menu mobile Portal đổi sang Drawer trượt từ bên trái
- Assignee: Frontend (phiên FIX-073-074, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-073-074-portal-drawer-card-colors · PR: —
- Blocked by: —
- Nguồn: Chủ dự án nghiệm thu FIX-072 đạt 99%, chốt FIX-073: menu mobile Portal hiện là panel nổi (`createPortal` + `fixed`, `w-64`, `bg-white/80 backdrop-blur-xl`, `lg:hidden`, `apps/web/src/components/portal/PortalHeader.tsx` ~dòng 349 sau FIX-072); Chủ dự án yêu cầu đổi sang **Drawer trượt từ bên trái**.
- Phạm vi: khối menu mobile trong `PortalHeader.tsx` — panel cố định bám cạnh trái màn hình, trượt ra từ trái (bề rộng ~280px, tối đa `calc(100vw - 3rem)`), có lớp nền mờ (backdrop) phủ phần còn lại của trang. Giữ nguyên mọi thứ khác: nội dung menu (Overview/Invoices...), trạng thái active `bg-emerald-100 text-emerald-800`, chỉ hiện mobile `lg:hidden`, pills desktop neo giữa không đổi. Đóng khi: chọn một mục · bấm backdrop · bấm lại hamburger · bấm Escape. **Nội dung trang KHÔNG dịch chuyển khi Drawer mở/đóng** (Drawer phủ lên trên, không đẩy layout); giữ `createPortal(..., document.body)` + `fixed`. Không đụng dropdown avatar (FIX-070), không đụng header trạng thái guest (FE-034).
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS (53/53, 7 files); parity en == vi 1100 = 1100 không đổi; quét i18n NONE missing; byte-check TASK/CHANGELOG (UTF-8 hợp lệ, không U+FFFD, số marker không tăng baseline 4/1); trình duyệt thật prod: 375px mở hamburger → Drawer trượt từ trái + backdrop + nội dung không dịch chuyển (so toạ độ khối đầu tiên trước/sau); chọn mục điều hướng đúng + Drawer đóng; bấm backdrop đóng; bấm lại hamburger đóng; Escape đóng; desktop 1440px pills neo giữa, không có Drawer. Không đổi API/backend/middleware; không thêm dependency; không thêm/đổi khoá i18n.
- Handoff: Muse rà soát branch trước; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.

---

## FIX-074 — Chi tiết dự án Portal: bố cục phẳng, card trắng (mẫu đã duyệt)
- Assignee: Frontend (phiên FIX-073-074, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-073-074-portal-drawer-card-colors · PR: —
- Blocked by: —
- Nguồn: Chủ dự án nghiệm thu FIX-072 đạt 99%, chốt FIX-074: trang chi tiết dự án Portal đổi sang bố cục phẳng theo mẫu đã duyệt (Space `mau-mau-portal`, chủ dự án duyệt 2026-12-02 kèm sửa vòng Progress mobile); phương án tạm nền card emerald-50 trước đó bị thay thế (không làm emerald-50). Phạm vi chỉ trang chi tiết dự án Portal + vòng Progress ở thẻ Tổng quan trên mobile; không đổi Landing, không đổi cấu trúc các trang Portal khác.
- File chính: `apps/web/src/app/[locale]/portal/projects/[projectId]/page.tsx`; vòng Progress dùng chung `apps/web/src/components/portal/PortalGlass.tsx` (`PortalProgressRing`); ring card thẻ Tổng quan `apps/web/src/app/[locale]/portal/page.tsx` chỉ chỉnh responsive mobile. Không đổi component `PortalGlassCard`/`portalGlassClass` dùng chung để không lan sang trang khác.
- **Nguyên tắc bắt buộc: bỏ card lồng card.** Trang nền `slate-50` (#F8FAFC); mọi card trắng `bg-white` (#FFFFFF) + viền `border-slate-200` (#E2E8F0), độc lập — không thẻ cha bọc các ô con, không ô con nhuộm `bg-emerald-100/50|60|70` (các vị trí trước đó ~dòng 81/94/335/339/378/405 và các vị trí khác trên trang đều bỏ tint).
- **Milestones và Tasks:** mỗi mục một card trắng duy nhất; các hàng bên trong chia nhau bằng `border-slate-100` (#F1F5F9) thay vì từng hộp riêng. Đầu trang (tiêu đề + vòng Progress + hàng số liệu) phẳng, không bọc trong card cha.
- **Màu chỉ nằm ở chữ và điểm nhấn:** nhãn/số liệu nhấn `emerald-700` (#047857) · vòng/thanh tiến độ `emerald-600` (#059669) · chữ chính `slate-900` (#0F172A) · chữ phụ `slate-500` (#64748B)/`slate-700` (#334155). Chip trạng thái giữ nguyên màu ngữ nghĩa hiện tại, không đổi hệ chip. Mẫu dùng đúng hex Tailwind production; không tự chế tông màu khác.
- **Mobile — vòng Progress:** ở bề ngang điện thoại vòng Progress tách xuống full một hàng và phóng lớn gần trọn bề ngang khung (tối đa ~360px, số % lớn theo); desktop giữ kích thước hiện tại (~104px). Vòng Progress ở thẻ Tổng quan khi xếp full hàng trên mobile cũng tăng cỡ tương ứng.
- **Skeleton khớp bố cục mới** (§9: skeleton là bản sao hình học nội dung thật): cập nhật skeleton trang này theo cấu trúc phẳng (đầu trang phẳng + card trắng độc lập + hairline slate-100 + vòng Progress full hàng mobile), không còn khung nested/tint.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS (53/53, 7 files); parity en == vi 1100 = 1100 không đổi; quét i18n NONE missing; byte-check TASK/CHANGELOG; trình duyệt thật prod desktop + 375px: không còn card lồng card, card trắng viền slate-200 trên nền slate-50, Milestones/Tasks mỗi mục một card + hàng chia border-slate-100, chữ tương phản rõ, ở 375px vòng Progress full hàng phóng lớn gần trọn bề ngang, skeleton khớp. Không đổi API/backend; không thêm dependency; không thêm/đổi khoá i18n.
- Handoff: Muse rà soát branch trước; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS. KHÔNG tự push / KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.

---

## FIX-072 — /portal khách không bị đá sang login + menu mobile nổi không đẩy nội dung
- Assignee: Frontend (phiên FIX-072, chủ dự án giao trực tiếp) · Level: L1 · Status: DONE
- Branch: fix/FIX-072-portal-landing-access · PR: —
- Blocked by: —
- Nguồn: nghiệm thu FE-034 (PR #171 đã merge) chủ dự án phát hiện 2 lỗi: (1) khách chưa đăng nhập vào `/portal` thấy landing NHÁY một thoáng rồi bị đẩy sang trang login; (2) menu hamburger mobile mở dạng panel trong luồng trang, đẩy toàn bộ nội dung bên dưới xuống, chủ dự án yêu cầu panel NỔI phủ nội dung.
- **Nguyên nhân Phần 1 (đã xác định trong code, sửa đúng chỗ):** `apps/web/src/app/[locale]/portal/page.tsx` còn một **guard cấp trang** tồn tại từ trước FE-034 (quanh dòng 88): `if (!isLoading && !session) router.replace("/portal/login");` — FE-034 đã thêm nhánh render `!session → <PortalLanding/>` + miễn trừ `/portal` ở `PortalAuthProvider` (FIX-064) và middleware, nhưng guard riêng của trang này vẫn chạy và đá khách đi ngay sau khi landing vừa hiện (đúng triệu chứng "nháy rồi chuyển"). FIX-072 **xoá/vo hiệu hoá redirect này cho trang gốc `/portal`** (trang này GIỜ LÀ trang công khai: có phiên → Tổng quan, không phiên → landing); việc bảo vệ các trang con đã có middleware + provider guard + guard riêng của từng trang con lo — KHÔNG đụng guard account/projects/invoices; `router.replace(...)` trong `PortalHeader` là của nút Đăng xuất (không phải redirect khách chưa đăng nhập) — giữ nguyên; RIÊNG đích đến sau Đăng xuất theo nghiệm thu FIX-072 Phần (b): `router.replace("/portal")` về landing. Giữ nguyên hành vi đã đạt: đã đăng nhập `/portal` → Tổng quan ngay; token chết ở trang con → về login (FIX-064/069).
- **Phạm vi Phần 2:** khối menu mobile (Tổng quan / Hoá đơn) trong `PortalHeader.tsx` đổi từ panel trong luồng sang **panel nổi**: `createPortal(..., document.body)` + `position: fixed` ngay dưới header, bám mẫu dropdown avatar FIX-070 (nổi trên nội dung, nền kính `bg-white/80 backdrop-blur-xl`, bóng đổ, bo góc `rounded-xl` đồng bộ), bề rộng gọn trong khung nhìn (`w-64 max-w-[calc(100vw-1rem)]`, kẹp `right` trong viewport), mở/đóng KHÔNG làm nội dung trang dịch chuyển (vị trí cuộn + toạ độ khối nội dung đầu tiên không đổi — kiểm chứng). Đóng khi: chọn một mục, bấm ra ngoài (mousedown ngoài cả nút hamburger lẫn panel), hoặc bấm lại nút hamburger (+ Escape); định vị lại khi scroll (capture) + resize; mục active vẫn tô nổi `bg-emerald-100 text-emerald-800`; `lg:hidden`, trạng thái desktop pill neo giữa không đổi; áp dụng cùng khối menu cho cả hai trạng thái header nếu dùng chung.
- Acceptance Criteria: tsc `--noEmit` PASS; `next build` PASS; `vitest run` PASS; parse JSON thật `messages/en.json` + `messages/vi.json` + parity en == vi (1100 key không đổi, không thêm khoá i18n); quét khoá i18n NONE missing; byte-check TASK.md/CHANGELOG.md (UTF-8 hợp lệ, không U+FFFD, marker double-encoding không tăng); trình duyệt thật prod: (a) profile sạch không cookie `/portal` landing hiện + Ở YÊN ≥5s không chuyển login cả /vi + /en; (b) đăng nhập client@demo.test/password → Tổng quan; đăng xuất → về landing; (c) chưa đăng nhập mở `/portal/invoices` → về login như cũ; (d) mobile 375px mở hamburger → panel nổi phủ nội dung, nội dung KHÔNG dịch chuyển, chọn mục điều hướng đúng, bấm ngoài panel đóng.
- Không đổi API/backend; không thêm dependency; không đụng guard các trang con khác.
- Handoff: Muse rà soát branch trước; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS. KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.

---

## FE-034 — Portal Landing Page công khai (Mẫu 1 "Chia đôi")
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fe/FE-034-portal-landing
- Nguồn: Chủ dự án tổng duyệt Lát 2 — Portal khách chưa đăng nhập vào /portal bị đẩy thẳng login và header FE-032 render avatar "?" khó coi. Chủ dự án duyệt thêm landing page công khai theo Mẫu 1 "Chia đôi" trong Space `mau-landing-page-portal`.
- Progress: `/portal` gốc trở thành trang công khai (khách → landing; đã đăng nhập → Tổng quan như cũ; sub-path /portal/* vẫn protected). Middleware exempt đúng `/portal` gốc; PortalAuthProvider guard FIX-064 exempt `/portal` gốc nhưng vẫn đá ở sub-path. Header FE-032 hai trạng thái (chưa đăng nhập: dải emerald mảnh + logo + cờ + nút Đăng nhập pill, không avatar/pill nav; đã đăng nhập: y nguyên). Nội dung landing Mẫu 1: hero hai cột, thẻ xem trước tĩnh, lưới Bento 4 tính năng, dải 3 bước nền emerald đậm, footer có sẵn. i18n `Portal.landing` EN+VI. Không đổi API/backend/staff/Super Admin; không thêm dependency.
- Cơ chế route công khai: middleware chỉ bảo vệ `isPortalPath && pathname !== "/portal"`; provider guard trả sớm khi `pathname === "/portal"` (hoặc "/portal/"), giữ nguyên redirect cho path con và token chết ở path con (FIX-064 không hồi quy).
- Blocked by: —
- Acceptance Criteria: tsc/build/vitest PASS; parity en==vi; byte-check TASK/CHANGELOG; (a) trình duyệt sạch /portal → landing + Đăng nhập, không avatar; (b) đăng nhập → Tổng quan; (c) đang đăng nhập /portal → Tổng quan; (d) chưa đăng nhập /portal/invoices → login; (e) token chết ở sub-path → login; (f) 375px không tràn ngang.
- Handoff: Muse rà soát branch; Chủ dự án nghiệm thu + merge. Task giữ IN_PROGRESS.

## FIX-071 — Khoá nút submit của form login cho tới khi hydration xong (phòng ngừa submit native lộ thông tin đăng nhập lên URL)
- Assignee: Frontend (Muse) · Level: L2 · Status: DONE
- Branch: fix/FIX-071-login-hydration-guard
- Nguồn: Chủ dự án tổng duyệt Lát 2 (2026-12-01), mục 1.3 — login Super Admin ở trình duyệt mới vẫn phải submit 2 lần. FIX-063 đã xử lý cơ chế locale-replace cho staff + Portal (đã nghiệm thu đạt); bề mặt Super Admin không có cơ chế đó trong code. Chủ dự án duyệt áp dụng bản vá phòng ngừa này ngày 2026-12-01.
- **Cơ chế đã xác nhận (hiện tượng thật, kiểm chứng được):** form login được bấm TRƯỚC khi React hydration hoàn tất (trang tải chậm; nặng nhất ở dev mode khi route ít dùng phải biên dịch ở lần mở đầu) thì trình duyệt thực hiện submit NATIVE theo mặc định của thẻ `<form>`: trang nạp lại như chưa từng bấm, và thông tin đăng nhập lọt lên query của URL dạng `?email=...&password=...`. Lần bấm thứ hai (sau khi hydration xong) mới chạy qua React như bình thường — triệu chứng khớp với báo cáo "phải submit 2 lần" của chủ dự án ở bề mặt Super Admin (bề mặt ít được mở nhất).
- **Giới hạn bằng chứng (ghi rõ, không suy đoán):** lỗi gốc "SA submit 2 lần" KHÔNG tái hiện được trong 5 kịch bản Playwright (prod + dev, mạng chậm, trình duyệt mới tinh — cả 5 đều đăng nhập được sau 1 lần submit) và audit code SA vẫn sạch. Bản vá này là HARDENING phòng ngừa cho đúng hiện tượng đã xác nhận ở trên (submit native trước hydration), KHÔNG khẳng định đó là toàn bộ nguyên nhân của mục 1.3; nếu triệu chứng còn tái diễn sau bản vá, bước tiếp theo là network trace trên máy chủ dự án.
- Phạm vi: hook dùng chung mới `apps/web/src/lib/auth/use-mounted.ts` (`useMounted`: false trong SSR/lần paint đầu, true sau khi component mount ở client; export qua barrel `lib/auth`). Cả 3 form login gắn hook này và nút submit thành `disabled={!mounted || isSubmitting}`: `components/auth/LoginForm.tsx` (staff), `components/portal/PortalLoginForm.tsx` (Portal), `components/super-admin/SuperAdminLoginForm.tsx` (Super Admin). Nút disabled ngay trong HTML server-render nên cú bấm/Enter trước hydration không kích hoạt được submit native; implicit submission bằng phím Enter cũng bị chặn vì nút submit mặc định đang disabled.
- Không đổi bất kỳ hành vi login nào khác (logic FIX-063/064/069 giữ nguyên), không đổi styling ngoài trạng thái disabled sẵn có của lúc đang submit, không thêm khoá i18n (parity giữ nguyên 1058).
- Kiểm chứng: tsc + next build + vitest PASS; parse JSON thật 2 file messages; quét i18n NONE missing; byte-check TASK/CHANGELOG (UTF-8 hợp lệ, marker double-encoding giữ baseline 4/1, U+FFFD = 0); kiểm thực tế nút submit có `disabled` trong HTML server-render của cả 3 trang login và tự enable sau khi mount (Playwright).
## FIX-070 — Dropdown avatar Portal bị cắt + avatar nhỏ ở header dropdown + nút cờ lớn hơn
- Assignee: Frontend (Muse) · Level: L1 · Status: DONE
- Branch: fix/FIX-070-portal-dropdown
- Nguồn: Chủ dự án tổng duyệt Lát 2 (2026-12-01), mục 2.1/3.3/3.4 — mở dropdown avatar ở Portal thì chỉ thấy khối tên + email, các mục menu (Tài khoản / Đổi mật khẩu / Đăng xuất) bị CẮT, không bấm Đăng xuất được. Chủ dự án bổ sung: khối header của dropdown thêm avatar nhỏ (chữ cái đầu, emerald, giống nút avatar) ở BÊN TRÁI tên + email; nút cờ tăng thêm kích thước (~44px).
- Nguyên nhân gốc (xác minh trong code): dropdown trong PortalHeader render tại chỗ kiểu `absolute right-0 top-full z-50` bên trong `<header>` có `backdrop-blur-xl` — backdrop-filter tạo stacking context nên z-50 của dropdown chỉ có hiệu lực bên trong header; các thẻ nội dung Portal (portalGlassClass cũng có backdrop-blur, stacking context riêng, đứng sau trong DOM) sơn đè lên nửa dưới của dropdown đúng như ảnh chủ dự án chụp (chỉ phần nằm trên hàng thẻ đầu tiên mới thấy).
- Cách sửa: dropdown render qua `createPortal(..., document.body)` với `position: fixed` tính từ `getBoundingClientRect()` của nút avatar — cùng cơ chế ActionMenu dùng chung (FIX-020): right-align, kẹp trong viewport (menu w-64 = 256px, cách mép tối thiểu 8px), định vị lại khi scroll (capture) + resize, click ngoài kiểm tra cả nút lẫn menu, đo vị trí bằng useLayoutEffect với trạng thái ẩn ban đầu. Khối header dropdown thêm avatar tròn h-9 w-9 (initials, emerald) bên trái tên + email. Nút cờ LocaleSwitcher: h-10 w-10 → h-11 w-11 (44px), cờ bên trong 24px → 28px; hành vi FIX-054/FIX-060 giữ nguyên. ConfirmDialog (z-[70]) vẫn nằm trên dropdown.
- Blocked by: —
- Acceptance Criteria: tsc/build/vitest PASS; parity en==vi không đổi (không thêm khoá i18n); quét i18n NONE missing; byte-check TASK/CHANGELOG (UTF-8 nghiêm ngặt, số marker lỗi mã hoá không tăng, không U+FFFD); dropdown mở đủ cả 3 mục ở desktop và 375px, không tràn viewport, bấm được Đăng xuất.
- Handoff: Muse rà soát branch trước; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS. KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.

---
## FIX-069 — Phiên chết giữa chừng: 401 ở fetch dữ liệu phải về trang login, không hiện lỗi thô
- Assignee: Frontend (Muse) · Level: L2 · Status: DONE
- Branch: fix/FIX-069-dead-session-401
- Nguồn: Chủ dự án tổng duyệt Lát 2 (2026-12-01), mục 2.1/2.2/2.4 — sau khi đổi mật khẩu ở trình duyệt A (mọi token khác bị thu hồi), phiên đang mở sẵn ở trình duyệt B không tự hồi phục: staff /clients hiện banner đỏ chứa text thô của API "Unauthenticated." kèm empty state trong khi shell vẫn hiện phiên cũ; Portal /portal/invoices hiện banner lỗi tải dữ liệu thay vì về trang login. FIX-064 mới xử lý đường RELOAD (bootstrap /me 401); lỗ hổng còn lại là 401 đến MUỘN, trong lúc điều hướng/fetch dữ liệu, khi provider vẫn giữ session đã cache.
- Nguyên nhân gốc (xác minh trong code): (1) proxy BFF staff `proxyToBackend` (lib/bff/proxy.ts) KHÔNG xoá cookie app_token khi backend trả 401 — chỉ riêng route /api/auth/me tự xoá, còn proxy Portal/SA đã xoá từ FIX-064; (2) không provider nào biết về 401 đến muộn: các helper fetch của từng module (lib/clients, leads, projects, team, invoices, notifications, analytics, reports, settings) ném lỗi kèm message thô của backend cho trang render, còn AuthProvider/PortalAuthProvider/SuperAdminAuthProvider vẫn giữ nguyên session.
- Cách sửa: (1) `proxyToBackend` xoá cookie app_token khi 401 đối với request mang cookie phiên thật (loại trừ invitation fallback), đối xứng với proxy Portal/SA; (2) module dùng chung mới `lib/auth/session-expired.ts`: bus tín hiệu theo bề mặt + hàm quyết định thuần `shouldExpireSession` (chỉ 401, chỉ namespace BFF của chính bề mặt đó, loại trừ các path auth-flow: login, select-agency, invitation preview/accept, forgot/reset-password Portal — 401 ở đó không phải phiên chết; 403/422 không bao giờ kích hoạt) + test Vitest; (3) mọi helper fetch của 3 bề mặt gọi `expireSessionIfUnauthorized` (9 module staff + lib/auth/api các hàm gắn với session: switch-agency/memberships/profile/change-password; Portal: profile.ts + mọi fetch trong 4 trang portal; SA: lib/super-admin/api request() + change-password); (4) cả 3 provider subscribe tín hiệu của bề mặt mình: còn session thì kết thúc phiên local (logout qua BFF để xoá cookie) và về trang login của bề mặt đó — staff replace /login trừ khi đang đứng ở bề mặt khác/trang auth (provider staff mount ở mọi trang theo FIX-054, không được cướp điều hướng của Portal/SA), Portal/SA dựa vào guard FIX-064 sẵn có sau khi session về null.
- Blocked by: —
- Acceptance Criteria: tsc/build/vitest PASS; parity en==vi không đổi (không thêm khoá i18n); quét i18n NONE missing; byte-check TASK/CHANGELOG (UTF-8 nghiêm ngặt, số marker lỗi mã hoá không tăng, không U+FFFD). Chủ dự án tổng duyệt lại: đổi mật khẩu ở trình duyệt A → phiên B đang mở (staff + Portal) tự về trang login khi thao tác/fetch tiếp theo, không còn banner lỗi thô.
- Handoff: Muse rà soát branch trước; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS. KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.

---
## FE-033 — Super Admin: giao diện đổi mật khẩu (BE-016 đã có API)
- Assignee: Frontend (OpenCode) · Level: L1 · Status: DONE
- Branch: fe/FE-033-super-admin-change-password
- Nguồn: Chủ dự án tổng duyệt Lát 2 mục 2.3 — backend Super Admin đã có endpoint `POST /api/v1/super-admin/auth/change-password` (QA xong) nhưng bề mặt Super Admin chưa có UI. Task này bổ sung UI; API đã có từ BE-016, đây là phần còn thiếu.
- Progress: BFF route đã có sẵn (`/api/super-admin/auth/change-password` qua proxy). Thêm trang `/super-admin/account` (tên + email chỉ đọc + form đổi mật khẩu dùng `PasswordInput`, validate client tối thiểu, map `CURRENT_PASSWORD_MISMATCH` sang chuỗi bản địa hoá, ghi chú các phiên khác bị đăng xuất) và link "Account" ở header shell Super Admin. Chuỗi mới vào namespace `SuperAdmin.account` (EN+VI). Không đụng staff/Portal, không đổi backend.
- Entry point lựa chọn: trang `/super-admin/account` + link ở header (ít xâm lấn, dễ thấy); không thêm dropdown.
- Blocked by: —
- Acceptance Criteria: tsc/build/vitest PASS; parity en==vi; byte-check TASK/CHANGELOG; đổi mật khẩu đúng sai đều hoạt động, phiên hiện tại giữ nguyên, các phiên khác bị đăng xuất, đăng nhập lại bằng mật khẩu mới được, mật khẩu cũ bị từ chối; đổi ngược lại mật khẩu cũ sau kiểm.
- Handoff: Muse rà soát branch; Chủ dự án nghiệm thu + merge. Task giữ IN_PROGRESS.

## FIX-068 — Select dùng chung có tìm kiếm + Timezone form tạo agency hiện chọn sẵn
- Assignee: Frontend (OpenCode) · Level: L1 · Status: DONE
- Branch: fix/FIX-068-searchable-select
- Phạm vi (chủ dự án, 2 phần):
  - **Phần 1 — Select dùng chung `apps/web/src/components/ui/Select.tsx` có tìm kiếm toàn hệ thống.** Khi popover mở, một ô nhập ở đầu danh sách; gõ để lọc theo label, KHÔNG phân biệt hoa/thường và KHÔNG phân biệt dấu tiếng Việt (NFD + bỏ dấu + đ→d; phân tách từ `_`/`-`/`.`/`/`/khoảng trắng chuẩn hoá nên "ho chi" khớp `Asia/Ho_Chi_Minh`, "dong" khớp `VND — Vietnamese Dong`, "Đồng" khớp "Dong"). Logic lọc tách ở `apps/web/src/lib/select.ts` (`normalizeForSearch`, `filterOptions`) + test Vitest `select.test.ts`. **Cơ chế đã chọn (một cơ chế duy nhất): mặc định bật tìm kiếm khi số option được render > 10 (`SEARCHABLE_THRESHOLD` = 10); danh sách ngắn giữ nguyên hành vi cũ; KHÔNG đổi/phá API props hiện có, không thêm prop mới.** Bàn phím trên danh sách đã lọc: ↑/↓ di chuyển highlight, Enter chọn, Escape đóng, click ngoài đóng như cũ; khi lọc không ra kết quả hiện một dòng trạng thái rỗng đã bản địa hoá; Enter trong ô tìm không submit form bao ngoài. Chuỗi mới vào namespace `Common`: `Common.select.searchPlaceholder` + `Common.select.noResults`, EN + VI đầy đủ. Mọi nơi đang dùng `Select` dùng chung tự được hưởng (~13 trang + InvoiceForm; đã grep toàn bộ điểm gọi). KHÔNG đụng trang Workspace Settings (vẫn `<select>` native, ngoài phạm vi).
  - **Phần 2 — Timezone form tạo agency Super Admin chưa hiện chọn sẵn.** Form đã có `defaultValues.timezone = "Asia/Ho_Chi_Minh"` và giá trị submit KHÔNG đổi; **KHÔNG đổi danh sách `CURRENCIES`/`getTimezones()`; KHÔNG đổi backend.** Sửa ở component `Select`: **luôn hiển thị giá trị hiện tại kể cả khi giá trị không nằm trong `options`, dựng label từ chính value** (thêm option tổng hợp không làm thay đổi giá trị được submit), một giá trị hợp lệ đã chọn không bao giờ hiện thành placeholder.
- **Chẩn đoán Phần 2 (đã kiểm tra trong trình duyệt thật, không chỉ suy luận code):** HeadlessChrome 152.0.0.0 (Chrome `/usr/bin/google-chrome`) + form tạo agency Super Admin thật đang chạy: `Intl.supportedValuesOf("timeZone")` trả **418** mục, **KHÔNG chứa chuỗi chính xác `"Asia/Ho_Chi_Minh"`, CHỨA `"Asia/Saigon"`** (mục Việt Nam duy nhất; tên canonical khác giữa engine ICU). `getTimezones()` dùng đúng danh sách trình duyệt → không có option khớp `value="Asia/Ho_Chi_Minh"` → `selected` rỗng → hiện placeholder. Nguyên nhân KHÔNG phải form/defaultValues. Đã kiểm Node v22.22.1 ICU trùng kết quả. **Sửa đúng nguyên nhân:** hiển thị value không có trong options (không đổi value được submit; backend Laravel `StoreAgencyRequest` `Rule::in(DateTimeZone::listIdentifiers())`, PHP `timezone_identifiers_list()` chứa `Asia/Ho_Chi_Minh`, đã `php artisan` kiểm PHP 8.5.4 → true). Vẫn lọc + chọn `Asia/Saigon` khi có trong danh sách. Đã tự mở form thật: Timezone hiện sẵn `Asia/Ho_Chi_Minh`; "ho chi"→mục đó; "tokyo"→`Asia/Tokyo`; Currency "dong"→`VND — Vietnamese Dong`; chọn bằng Enter; cả `/vi`; **submit end-to-end tạo agency → 201 `timezone=Asia/Ho_Chi_Minh`, `base_currency=VND`** trên Laravel thật; danh sách ngắn không có ô tìm + bàn phím/click-ngoài như cũ. Đã kiểm tra trình duyệt thật (Chrome) ở 3 bề rộng 375 / 768 / 1440 px: không tràn ngang, nhãn + lọc + Enter đúng ở cả 3.
- Không đổi API/contract, không thêm dependency, không đổi `VERSION.md`.
- Handoff: Muse rà soát branch trước; Chủ dự án nghiệm thu + merge; task giữ IN_PROGRESS. KHÔNG tự mở PR / KHÔNG tự review / KHÔNG tự merge.

---

## FE-032 — Header Portal mới (pill neo giữa + hàng ngữ cảnh + avatar dropdown)
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fe/FE-032-portal-header
- Nguồn: Chủ dự án nghiệm thu FE-031 và chốt thiết kế Header Portal sau 4 mẫu (Space `mau-header-portal`): **Mẫu 1 (pill neo giữa tuyệt đối) + thêm hàng ngữ cảnh phía trên lấy từ Mẫu 3**. FE-032 hiện thực hoá header mới.
- Progress: H1 hàng ngữ cảnh (client company + agency từ session, emerald đậm trên nền nhạt, ellipsis, ẩn nếu thiếu dữ liệu, mobile một dòng); H2 thanh header pill neo giữa absolute (Overview + Invoices, Account rời pill), cờ tăng kích thước ~40px; H3 avatar tròn + dropdown (tên+email, Tài khoản, Đổi mật khẩu → #change-password, vạch ngăn, Đăng xuất qua ConfirmDialog dùng chung); H4 mobile hamburger panel; thêm id `change-password` ở section đổi mật khẩu trang account. Không đổi route/logic auth/staff. i18n khoá `Portal.header.*` EN+VI.
- Blocked by: —
- Acceptance Criteria: tsc/build/vitest PASS; parity en==vi; byte-check TASK/CHANGELOG; pill giữa cân ở desktop, dropdown mở/đóng đúng, #change-password đúng section, logout confirm (Huỷ không thoát, Đồng ý mới thoát), hamburger mobile, cờ đổi ngữ không giật. Task giữ IN_PROGRESS; KHÔNG tự mở PR/review.
- Handoff: Muse rà soát branch; Chủ dự án nghiệm thu + merge.

## FIX-064 — Portal kẹt màn hình trắng (blank shell) sau khi token bị thu hồi
- Assignee: Frontend (Muse) · Level: L2 · Status: DONE
- Branch: fix/FIX-064-portal-dead-session
- Nguồn: Chủ dự án nghiệm thu Lát 2 (2026-12-01), mục 2.5 — client đổi mật khẩu ở trình duyệt này; phiên Portal ở trình duyệt còn lại không bị đăng xuất ngay (chấp nhận được, token auth không có kênh push), nhưng sau khi RELOAD thì Portal chỉ còn layout/header, không nội dung, không form login (blank shell). Bề mặt staff tự hồi phục đúng (về form login).
- Progress: Nguyên nhân gốc (đã xác minh trong code): route BFF staff GET /api/auth/me xoá cookie app_token khi backend trả 401, còn proxy BFF của Portal (portalProxyToBackend) và Super Admin (superAdminProxyToBackend) thì không bao giờ xoá cookie khi 401. Cookie chết nhưng vẫn còn đó khiến middleware vẫn coi khách là đã đăng nhập và bounce /portal/login ngược về /portal, trong khi guard của các trang Portal lại đẩy về /portal/login — vòng lặp chốt ở trang render null khi không có session: chỉ còn khung layout. Trang invoices của Portal còn không có guard riêng nên kẹt trắng kể cả khi đứng một mình; trang agencies của Super Admin cũng không có guard, token chết thì kẹt skeleton vĩnh viễn (cùng bẫy, đã sửa cùng lúc). Cách sửa: (1) hai proxy xoá cookie phiên tương ứng khi backend trả 401 cho request mang cookie phiên thật (không áp cho luồng invitation fallback); (2) PortalAuthProvider và SuperAdminAuthProvider có guard cấp provider: bootstrap kết thúc mà không có session và đang đứng ở trang cần đăng nhập thì replace về trang login tương ứng (trang auth được miễn trừ) — lúc đó cookie chết đã bị proxy xoá nên middleware cho qua. Hành vi live (không reload) giữ nguyên theo ý chủ dự án.
- Blocked by: —
- Acceptance Criteria: client đổi mật khẩu ở trình duyệt A; reload phiên Portal ở trình duyệt B thì về thẳng form /portal/login (không blank shell); Super Admin với token chết cũng về form login thay vì kẹt skeleton; đăng nhập/đăng xuất bình thường không hồi quy; tsc/build/vitest PASS; parity en == vi giữ nguyên.
## FIX-063 — Đăng nhập phải submit 2 lần ở trình duyệt mới (staff + Portal)
- Assignee: Frontend (Muse) · Level: L2 · Status: DONE
- Branch: fix/FIX-063-login-double-submit
- Nguồn: Chủ dự án nghiệm thu Lát 2 (2026-12-01), mục 1.8 — ở tab ẩn danh/trình duyệt chưa có cookie, submit đăng nhập lần đầu không vào được (bị trả về form login), submit lần hai mới vào; nếu cookie NEXT_LOCALE trùng locale của tài khoản thì một lần là vào.
- Progress: Nguyên nhân gốc (đã xác minh trong code): login() và selectAgency() của staff context (và login() của Portal context) gọi applyStoredLocale ngay trong lúc xử lý đăng nhập — hàm này router.replace chính trang auth hiện tại (/login, /select-agency, /portal/login) sang locale đã lưu của tài khoản, đua với replace của form tới trang đích (vốn đã mang theo locale từ FIX-049). Khi replace của trang auth thắng, cây [locale] remount và nuốt điều hướng của form, người dùng kẹt ở form login bằng ngôn ngữ còn lại dù cookie phiên đã hợp lệ; lần submit hai thì locale đã khớp nên applyStoredLocale no-op và điều hướng đích thắng. Cách sửa: applyStoredLocale không bao giờ replace khi đang đứng trên trang auth (isStaffAuthPath / isPortalAuthPath trong lib/auth/login-nav.ts, có test Vitest); bootstrap phiên trên các trang trong app vẫn áp locale đã lưu như cũ, FIX-049 và FIX-054 giữ nguyên. Bề mặt Super Admin đã rà soát: applyStoredLocale ở đó là no-op và login() không gọi nó, luồng server (middleware + RSC) kiểm bằng curl sạch — không có cơ chế tương tự, không sửa.
- Blocked by: —
- Acceptance Criteria: ở trình duyệt sạch, đăng nhập staff và Portal vào được ngay từ lần submit đầu tiên kể cả khi locale tài khoản khác locale URL; chuyển ngữ trong app và cơ chế FIX-054 không hồi quy; tsc/build/vitest PASS; parity en == vi giữ nguyên.
- Handoff: Muse mở PR; Chủ dự án nghiệm thu lại (tổng duyệt) + merge.

---

## FIX-062 — Củng cố profile PATCH theo 2 finding non-blocking của QA-012
- Assignee: Backend (Muse) · Level: L2 · Status: DONE
- Branch: fix/FIX-062-profile-hardening
- Nguồn: QA-012 (rà soát BE-018, DEC-035) kết luận PASS kèm 2 finding NON-BLOCKING; Chủ dự án chỉ đạo xử lý triệt để.
- Progress: (1) tokenBoundMembership cộng kiểm tra sở hữu — membership chỉ được nhận khi membership->user_id khớp người gọi (giống ResolveTenant); token bị đóng dấu membership của người khác thì resolve thành null: không ghi job_title/phone vào membership lạ, không trả block membership. (2) Response PATCH profile ở cả hai bề mặt xây identity payload kèm membership như login và /me — Portal hết trả data.client_id = null, staff hết trả roles/permissions rỗng. Kèm 3 test mới trong ProfileUpdateTest khoá cả hai hành vi.
- Blocked by: —
- Acceptance Criteria: suite xanh trên SQLite và MySQL 8; Pint PASS; các chỉ số byte-check giữ đúng baseline (U+FFFD = 0, không tăng ký tự lạ).
- Handoff: Muse mở PR; Chủ dự án merge. Hai finding gốc thuộc vòng QA-012 đã PASS nên không mở vòng QA riêng, trừ khi chủ dự án yêu cầu.

---

## FIX-061 — Layout trang Workspace Settings gọn hơn
- Assignee: Frontend (OpenCode) · Level: L1 · Status: DONE
- Branch: fix/FIX-061-settings-layout
- Progress: S1 — container py-8→py-6, max-w-3xl→max-w-5xl; form Thông tin chung grid gap-4 lg:grid-cols-2, Name/Slug full-width (lg:col-span-2), Currency+Timezone pair; payment form giữ nguyên.
- Blocked by: —
- Acceptance Criteria: ở ~1440px Currency+Timezone cùng hàng, trang gọn hơn; ở ~900px/375px về 1 cột không vỡ; lưu thử không đổi hành vi; tsc/build/vitest PASS.
- Handoff: Muse review, KHÔNG tự review, KHÔNG merge, KHÔNG mở PR.
## FIX-060 — Portal dùng nút cờ tròn chuyển ngữ giống bên staff
- Assignee: Frontend (OpenCode) · Level: L1 · Status: DONE
- Branch: fix/FIX-060-portal-flag-toggle
- Progress: S1 — LocaleSwitcher rewritten as circular flag toggle; FIX-054 write-through preserved; aria-label/title use Common.switchLanguage.
- Blocked by: —
- Acceptance Criteria: nút cờ đúng locale; bấm đổi ngữ + URL prefix; reload không giật; tsc/build/vitest PASS.
- Handoff: Muse review, KHÔNG tự review, KHÔNG merge, KHÔNG mở PR.
## BE-018 — Profile mở rộng + đổi mật khẩu Portal (Lát 2 Phase 2)
- Assignee: Backend (Muse) · Level: L3 · Status: DONE
- Branch: be/BE-018-profile-change-password
- Contract: DEC-035 / docs/PROFILE_CONTRACT.md
- Progress: Mở rộng UpdateProfileRequest dùng chung (locale chuyển required → sometimes giữ tương thích ngược; cộng name + job_title/phone bám rule thư mục thành viên; PATCH không mang trường nào → 422 VALIDATION_FAILED). Staff PATCH: name/locale ghi identity, job_title/phone ghi đúng membership mà token ghim (tra qua Tenant::bypass kèm comment lý do — route cố ý ngoài tenant middleware như BE-013); Portal PATCH chỉ áp name/locale, không bao giờ ghi job_title/phone cho client membership. membershipPayload cộng job_title + phone (D2); response PATCH hai bề mặt cộng block membership; identityPayload hai bề mặt cộng last_login_at (D7). Thêm POST /portal/auth/change-password sao chép đúng ngữ nghĩa staff (chung ChangePasswordRequest, CURRENT_PASSWORD_MISMATCH, thu hồi mọi token khác giữ token hiện tại, tenant middleware). Không migration, không khoá quyền mới. Tests: tests/Feature/Auth/ProfileUpdateTest.php (10 test) — ghi đúng chỗ + membership workspace khác không đổi, xoá bằng chuỗi rỗng, validate độ dài, payload membership, Portal không áp job_title, đổi mật khẩu Portal (đúng/sai/ngắn + chính sách token + đăng nhập lại bằng mật khẩu mới), regression token staff, token chéo bề mặt 403, token select/invitation 403.
- Blocked by: —
- Acceptance Criteria: PHPUnit xanh trên SQLite + MySQL 8; migrate:fresh sạch; Pint PASS; QA-012 PASS.
- Handoff: OpenCode QA-012 rà soát; Chủ dự án nghiệm thu + merge.

---

## QA-012 — Rà soát BE-018 (Profile + đổi mật khẩu Portal)
- Assignee: QA (OpenCode) · Level: L2 · Status: DONE
- Branch: qa/QA-012-be018-review
- Contract: DEC-035 / docs/PROFILE_CONTRACT.md
- Progress: 2026-11-30 — OpenCode QA tại merge `f4f7e8b` (PR #155). Tĩnh: D1–D8 khớp code; `tokenBoundMembership` chỉ tra theo `membership_id` đóng trên token kèm comment lý do bypass; route mới `POST /portal/auth/change-password` trong `ability:portal` + `tenant`, PATCH profile hai bề mặt vẫn ngoài `tenant` như BE-013; không migration, không khoá quyền mới, email không ghi được qua đường nào. Suite: SQLite **298 passed (1779 assertions)**, MySQL 8 **298 passed (1779 assertions)**, Pint PASS (6 file). Probe P1–P6 đạt: job_title/phone chỉ ghi membership của token (membership agency khác không đổi, block response = agency A); Portal bỏ qua job_title/phone nhưng áp name/locale; Portal change-password sai → 422 `CURRENT_PASSWORD_MISMATCH` bản địa hoá vi, đúng → token khác 401 / token hiện tại 200, đăng nhập mật khẩu mới OK / cũ 401; token chéo bề mặt + select/invitation → 403 `FORBIDDEN`; PATCH rỗng → 422 `VALIDATION_FAILED`, PATCH `{locale}` → 200; `last_login_at` có trong login + /me hai bề mặt và đổi sau đăng nhập lại. Không blocking; 2 non-blocking: (1) `tokenBoundMembership` không tự kiểm `user_id` như `ResolveTenant` (phòng thủ; hiện không khai thác được vì token chỉ gán membership của chính user); (2) Portal PATCH trả `data.client_id = null` do gọi `identityPayload($user)` không kèm membership (có từ BE-013) dù block `membership.client` vẫn đúng — FE-031 nên đọc `membership.client.id`.
- Blocked by: — (BE-018 đã merge).
- Acceptance Criteria: báo cáo PASS/FAIL kèm bằng chứng từng probe; suite xanh trên SQLite + MySQL 8.
- Handoff: PASS — Muse xử lý finding non-blocking (nếu muốn); Chủ dự án merge `qa/QA-012-be018-review`.

---

## FE-030 — Trang Profile staff (Lát 2)
- Assignee: Frontend (OpenCode) · Level: L3 · Status: DONE
- Branch: fe/FE-030-profile-page
- Contract: DEC-035 / docs/PROFILE_CONTRACT.md
- Progress: Chưa bắt đầu. Trang /profile trong nhóm route (app) (đặt ngoài nhóm là crash — bài học FE-029): mục Thông tin cá nhân (name sửa được, email chỉ-đọc kèm dòng giải thích D4), mục Thông tin trong workspace này (job_title/phone + ghi chú phổ thông bắt buộc của D1), mục Đổi mật khẩu nối endpoint staff sẵn có qua BFF route api/auth/change-password mới, dòng lần đăng nhập gần nhất (D7, gọi đúng là mốc đăng nhập). Kích hoạt mục Profile ở Sidebar theo mẫu FE-029. Không thêm bộ chọn ngôn ngữ (D6). i18n namespace Profile EN+VI đầy đủ.
- Blocked by: —
- Acceptance Criteria: tsc/build/Vitest PASS; parity en==vi; lưu xong thấy xác nhận tại chỗ (kèm mẫu đã-lưu của FIX-058 khi task đó đã làm); Chủ dự án nghiệm thu bằng mắt.
- Handoff: Muse rà soát diff; Chủ dự án nghiệm thu + merge; KHÔNG tự review.

---

## FE-031 — Trang Tài khoản Portal (Lát 2)
- Assignee: Frontend (OpenCode) · Level: L3 · Status: DONE
- Branch: fe/FE-031-portal-account
- Contract: DEC-035 / docs/PROFILE_CONTRACT.md
- Progress: Đã bắt đầu (OpenCode, 2026-11-30). Trang /portal/account trong layout Portal hiện có (PortalAuthProvider + header + cờ ngôn ngữ), thẻ kính PortalGlass, max-w-7xl: ngữ cảnh chỉ-đọc (tên client từ membership.client.name + tên agency + email đăng nhập chỉ-đọc D4 + "Lần đăng nhập gần nhất" từ last_login_at D7; không dựa vào field client_id rỗng cấp cao QA-012/FIX-062); sửa tên hiển thị → PATCH /portal/auth/profile qua BFF /api/portal/auth/profile (mở rộng lib/portal-auth/profile.ts, không tạo route trùng), cập nhật session từ response, dòng "đã lưu" dưới Save + icon check tự mờ sau vài giây (FIX-058); đổi mật khẩu Current + New (PasswordInput) → POST /portal/auth/change-password qua BFF Portal MỚI /api/portal/auth/change-password (portalProxyToBackend, cookie portal_token), map CURRENT_PASSWORD_MISMATCH bản địa hoá không hiện message thô, ghi chú các thiết bị khác bị đăng xuất phiên hiện tại giữ nguyên; emerald + chữ emerald đậm trên nền emerald nhạt; responsive 375px không tràn; không bộ chọn ngôn ngữ (D6). i18n Portal.account EN+VI parity. Thêm pill thứ ba "Account" vào PortalNav sau Overview/Invoices (active khi /portal/account). Không đụng bề mặt staff/Super Admin. Làm ở worktree riêng agency-fe031, không chung working tree với FE-030.
- Blocked by: BE-018 + QA-012.
- Acceptance Criteria: tsc/build/Vitest PASS; parity en==vi; đổi mật khẩu xong phiên hiện tại còn nguyên, thiết bị khác bị đăng xuất; Chủ dự án nghiệm thu bằng mắt.
- Handoff: Muse rà soát diff; Chủ dự án nghiệm thu + merge; KHÔNG tự review.
## FIX-058 — Thông báo "đã lưu" tại điểm thao tác cho mọi thao tác lưu (toàn hệ thống)
- Assignee: Muse (chủ dự án chuyển từ phiên OpenCode sang Muse ngày 2026-12-09 vì quota OpenCode ở máy công ty — cùng ngoại lệ FE-036/FE-037) · Level: L2 · Status: DONE
- Branch: fix/FIX-058-saved-confirmation
- Nguồn: feedback chủ dự án khi nghiệm thu cuối Lát 1 (2026-11-30) — lưu cấu hình ở trang Settings xong không có bất kỳ phản hồi nào, người dùng không biết đã lưu được chưa, phải reload để kiểm chứng, rất phiền. Chủ dự án từng nêu nhu cầu Toast cho thao tác Save Changes; khi chốt lại, chủ dự án để Muse chọn cách tích hợp và nhấn mạnh ÁP DỤNG TOÀN HỆ THỐNG.
- Cách làm đã chốt (Muse chọn theo uỷ quyền của chủ dự án, 2026-11-30): KHÔNG xây hệ thống Toast toàn cục (hệ thống hiện chưa có Toast nào — grep apps/web/src = 0); thay vào đó hiện dòng xác nhận "đã lưu" NGAY DƯỚI nút Save tại điểm thao tác (kèm icon check, tự mờ sau vài giây) — đúng tinh thần DEC-025 phản hồi tại điểm tương tác, rẻ và không cần hạ tầng mới. Lỗi vẫn hiện tại điểm tương tác như hiện nay, không đổi.
- Progress: Đã làm xong phần triển khai 2026-12-09 (chờ gate + nghiệm thu chủ dự án). Đã trích mẫu chuẩn từ Portal account (FE-033) thành component dùng chung `components/ui/SavedConfirmation.tsx` (hook `useSavedConfirmation` + component `SavedConfirmation`, khoá chung mới `Common.saved` EN+VI; mờ dần ở 2,5s, ẩn hẳn ở 3s). Đã có sẵn từ trước, giữ nguyên: Portal account (mẫu gốc), Profile staff (2 form — có icon + tự ẩn 3s nhưng chưa có hiệu ứng mờ dần, dòng nằm trên nút), Super Admin account (có dòng + icon check; timer tự ẩn đã khai báo nhưng chưa được nối — ghi nhận, chưa sửa). Chuẩn hoá về mẫu chung: Settings (form chung — trước chỉ có chữ, không icon/không mờ dần, dòng nằm trên nút; form thanh toán — trước đặt state nhưng KHÔNG render dòng dưới nút của chính nó), Finance payment-details (trước là hộp banner xanh lá, không icon/không tự ẩn). Bổ sung mới: chi tiết thành viên (form hồ sơ + form vai trò), chi tiết team (form sửa). Hai khoá lẻ nay mồ côi đã dọn: `Settings.saved`, `Finance.paymentDetails.saved` (parity 1191 → 1190). KHÔNG áp dụng (có lý do): các form đóng/chuyển trang ngay khi lưu xong (tạo khách hàng/lead/dự án/team, sửa hoá đơn, tạo agency Super Admin...) và các form thêm mục mà mục mới hiện ngay trong danh sách (liên hệ, ghi chú, hoạt động, thành viên, milestone, task, checklist, bình luận, ghi thanh toán...) — phản hồi trực quan đã có sẵn tại chỗ.
- Blocked by: — (làm sau Lát 2 hoặc xen khi chủ dự án sắp xếp; phần Profile chờ FE-030)
- Acceptance Criteria: mọi thao tác lưu trong hệ thống đều có xác nhận "đã lưu" ngay tại chỗ, không cần reload để biết kết quả; tsc/build/Vitest PASS; parity en==vi.
- Handoff: Muse soạn prompt + rà soát; Chủ dự án nghiệm thu + merge.

---

## FIX-059 — Hộp thoại xác nhận trước khi Đăng xuất
- Assignee: Muse (chủ dự án chuyển việc từ phiên OpenCode sang Muse ngày 2026-12-09 vì quota OpenCode ở máy công ty — cùng ngoại lệ FE-036/FE-037) · Level: L1 · Status: DONE
- Branch: fix/FIX-059-logout-confirm-dialog
- Nguồn: feedback chủ dự án khi nghiệm thu cuối Lát 1 (2026-11-30) — mục Cài đặt workspace nằm ngay cạnh nút Đăng xuất trong menu người dùng ở Sidebar, rất dễ bấm nhầm mà không có rào chắn nào; hiện logout() được gọi thẳng, không xác nhận. Phạm vi mở rộng theo brief chủ dự án 2026-12-09: cả staff + Super Admin qua ConfirmDialog, kèm nâng cấp icon lớn cho ConfirmDialog.
- Progress: Đã triển khai, chờ gate + chủ dự án nghiệm thu. (1) Staff: nút Đăng xuất ở menu người dùng (Sidebar) mở ConfirmDialog trước khi logout — đúng mẫu Portal đã có (PortalHeader: confirm với title/confirmLabel/intent "revoke", key riêng theo bề mặt: Shell.userMenu.signOutConfirmTitle/signOutConfirmMessage mới, en+vi). (2) Super Admin: rà soát cho thấy SA CHƯA có nút đăng xuất nào trong UI (logout chỉ chạy nội bộ khi phiên chết — FIX-069) nên đã thêm nút Đăng xuất ở header SA (component SuperAdminSignOutButton, chỉ hiện khi có phiên) đi qua cùng ConfirmDialog, key SuperAdmin.account.signOut/signOutConfirmTitle/signOutConfirmMessage mới. (3) ConfirmDialog nâng cấp: icon lớn (h-6 w-6) trong vòng tròn tint mềm (h-12 w-12) trên tiêu đề, khớp intent — delete → icon alert-triangle, vòng bg-red-100/text-red-600; revoke → icon shield-alert, vòng tint thương hiệu bg-primary/10/text-primary; caller truyền icon riêng được (cả 3 điểm đăng xuất truyền "log-out"). Icon.tsx thêm "alert-triangle" (path Lucide triangle-alert, cùng phong cách stroke). Không đổi logic đăng xuất/API, không đổi màu nút bấm. i18n +5 key mỗi ngôn ngữ (parity 1191 → 1196). Logout hệ quả sau chuyển quyền sở hữu (team/members/[id]) KHÔNG thêm xác nhận — bản thân thao tác chuyển quyền đã qua ConfirmDialog, logout là hệ quả bắt buộc do token bị thu hồi.
- Blocked by: —
- Acceptance Criteria: bấm Đăng xuất hiện hộp thoại; Huỷ thì ở lại phiên, Xác nhận thì đăng xuất như cũ; tsc/build/Vitest PASS.
- Handoff: Muse triển khai + gate; Chủ dự án nghiệm thu + merge.

---

## FIX-057 — Nút Back ở chi tiết hoá đơn Portal đưa lên trên thẻ chi tiết
- Assignee: Frontend (OpenCode) · Level: L1 · Status: DONE
- Branch: fix/FIX-057-portal-invoice-back-top
- Progress: Chủ dự án duyệt giao diện chi tiết hoá đơn (FIX-056) với một điểm nhỏ: liên kết Back ở trang chi tiết hoá đơn Portal nằm dưới thẻ chi tiết; đã dời nguyên khối lên trên thẻ (đầu vùng nội dung chính), giữ nguyên style dạng chữ §15 (chevron + nhãn, không viền/nền), href và khoá i18n. Trang chi tiết hoá đơn nội bộ đã có Back ở trên, không đụng. (Entry giấy tờ do Muse bổ sung ở vòng rà soát — phiên FE chỉ nộp code.)
- Blocked by: —
- Acceptance Criteria: tsc/build/Vitest xanh; mở chi tiết hoá đơn Portal thấy Back ở trên thẻ, bấm quay về danh sách.
- Handoff: Chủ dự án nghiệm thu trực tiếp, KHÔNG tự merge.
## FIX-053 — Super Admin form agency dùng dropdown Currency/Timezone
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fix/FIX-053-super-admin-dropdowns
- Progress: S1 — đổi input currency/timezone sang Select dùng CURRENCIES/getTimezones từ lib/settings/currency-timezone.ts; S2 — giấy tờ. Bổ sung theo quyết định chủ dự án (2026-11-30, commit follow-up của Muse): form đặt mặc định sẵn VND + Asia/Ho_Chi_Minh (vẫn đổi được qua dropdown).
- Blocked by: FE-029 (#146 merged)
- Acceptance Criteria: dropdown mở được, VND đầu danh sách, chọn được Asia/Ho_Chi_Minh, form gửi đúng giá trị, tsc/build/vitest PASS.
- Handoff: Muse review, KHÔNG tự review, KHÔNG merge, KHÔNG mở PR.

---

## FIX-056 — Chi tiết hoá đơn Portal văng lỗi + khối thanh toán không hiện ở cả hai trang chi tiết hoá đơn
- Assignee: Frontend (Muse, theo yêu cầu trực tiếp của chủ dự án) · Level: L3 · Status: DONE
- Branch: fix/FIX-056-portal-invoice-detail-contract
- Progress: Lộ ra khi nghiệm thu FE-029/FIX-055 — dữ liệu API tải thành công nhưng trang chi tiết hoá đơn Portal báo Application error. Nguyên nhân: trang đọc lệch shape của PortalInvoiceResource ở 3 điểm: (1) `invoice.client.name` — resource Portal không trả `client` (khách đang xem chính hoá đơn của mình) → undefined.name ném TypeError, sập trang; (2) trang đọc `agency_payment_details` trong khi cả hai resource (Portal + nội bộ) đều đặt tên `payment_details` → khối thông tin thanh toán + ảnh QR (FE-029) không bao giờ hiện, ở CẢ trang Portal lẫn trang chi tiết hoá đơn nội bộ (bên nội bộ không sập vì có client thật và khối bị ẩn âm thầm sau điều kiện &&); (3) type thừa `stored_status` Portal không trả. Sửa phía FE, bám đúng resource: Portal lấy tên khách từ session; đổi tên field thành `payment_details` ở types dùng chung + cả hai trang chi tiết; bỏ field thừa. Backend không đổi.
- Blocked by: —
- Acceptance Criteria: tsc/build/Vitest xanh; mở chi tiết hoá đơn Portal không lỗi, hiện khối ngân hàng + QR khi agency có cấu hình; trang nội bộ cũng hiện khối thanh toán.
- Handoff: Chủ dự án nghiệm thu trực tiếp (gộp vào phần kiểm lại FE-029), KHÔNG tự merge.

---

## FIX-054 — Portal nhảy ngôn ngữ liên tục khi trình duyệt có cả phiên staff
- Assignee: Frontend (Muse, theo yêu cầu trực tiếp của chủ dự án) · Level: L3 · Status: DONE
- Branch: fix/FIX-054-portal-locale-oscillation
- Progress: Triệu chứng lộ ra khi nghiệm thu FE-029: mở Portal trong trình duyệt đang có phiên staff thì ngôn ngữ lật qua lại vô hạn trên URL và header. Nguyên nhân: AuthProvider staff gắn ở layout gốc nên chạy cả trên trang Portal/Super Admin, applyStoredLocale áp locale đã lưu của tài khoản staff lên mọi bề mặt; PortalAuthProvider làm ngược lại với locale của tài khoản client — hai provider giành nhau, mỗi lần đổi locale cây giao diện dựng lại và bootstrap chạy lại. Sửa: (1) applyStoredLocale phía staff bỏ qua khi pathname thuộc /portal hoặc /super-admin (chặn một điểm duy nhất, mọi nơi gọi đều qua đây); (2) LocaleSwitcher của Portal lưu lựa chọn vào tài khoản client qua updateProfileLocale sẵn có (trước đây không ai gọi nên khách đổi ngôn ngữ xong bị kéo về locale cũ ở lần dựng lại sau).
- Blocked by: —
- Acceptance Criteria: tsc/build/Vitest xanh; kiểm tay: staff (VI) + Portal (EN) cùng trình duyệt đứng yên không nhảy; Portal đổi sang VI thì tải lại vẫn VI; trang nội bộ không bị ảnh hưởng.
- Handoff: Chủ dự án nghiệm thu trực tiếp (gộp vào phần kiểm lại FE-029), KHÔNG tự merge.

---

## BE-017 — Workspace Settings API: settings chung, QR thanh toán, PDF nhúng QR
- Assignee: Backend (Muse) · Level: L3 · Status: DONE
- Branch: be/BE-017-workspace-settings
- Contract: DEC-034 / docs/WORKSPACE_SETTINGS_CONTRACT.md
- Progress: Đang triển khai. Migration thêm cột nullable `payment_qr_path` vào agencies; permission mới `agencies.settings.manage` (Owner + Admin) trong config/rbac.php; endpoints theo tenant context (không nhận agency id từ client): GET/PATCH `/agencies/current/settings` (payment_details nhúng cùng shape FIX-031, cờ `payment_qr.present`, không bao giờ lộ stored path), POST/DELETE/GET `/agencies/current/payment-qr` (private disk theo mẫu ProjectFileStore, chỉ png/jpg/webp ≤ 5MB, thay ảnh xoá file cũ), GET `/portal/payment-qr` ghim agency của membership client; PDF hoá đơn nhúng QR dạng data URI khi agency có ảnh. Test: tests/Feature/Settings/WorkspaceSettingsTest (quyền, validate, tenant isolation, vòng đời QR, Portal, PDF).
- Blocked by: —
- Acceptance Criteria: PHPUnit xanh SQLite + MySQL 8; migrate:fresh sạch trên MySQL 8; Pint sạch; byte check sạch.
- Handoff: OpenCode QA review (QA-011), KHÔNG tự review, KHÔNG merge.

---

## QA-011 — QA BE-017 Workspace Settings API
- Assignee: QA (OpenCode) · Level: L2 · Status: DONE
- Branch: —
- Contract: DEC-034 / docs/WORKSPACE_SETTINGS_CONTRACT.md
- Progress: Chưa bắt đầu. Rà soát BE-017: diff đúng phạm vi contract; PHPUnit xanh trên SQLite + MySQL 8; probe đối kháng — token agency A đọc/stream QR của B → 404; vai trò ngoài Owner/Admin sửa settings/tải QR → 403; file giả mạo (đổi đuôi, quá 5MB) → 422; stored path không xuất hiện trong bất kỳ response nào; PDF có/không QR đều xuất được.
- Blocked by: BE-017.
- Acceptance Criteria: Báo cáo PASS/FAIL kèm bằng chứng từng probe; giấy tờ + byte check sạch.
- Handoff: Báo cáo về Muse qua chủ dự án, KHÔNG tự sửa code, KHÔNG merge.
QA đã thực hiện và PASS — trạng thái cập nhật tại đóng gói release 1.1.0.

---

## FIX-052 — Portal polish sau tổng duyệt: bề ngang max-w-7xl + đậm bề mặt card
- Assignee: Frontend (OpenCode — FE dự bị) · Level: L2 · Status: DONE
- Branch: fix/FIX-052-portal-width-color
- Contract: docs/UI_GUIDELINES.md §2 / §4 / §9 (tổng duyệt FE-028 của chủ dự án)
- Progress: Hai góp ý sau tổng duyệt của chủ dự án: (1) bề ngang Portal đang bó ở `max-w-5xl` (dashboard/chi tiết) và `max-w-4xl` (hoá đơn) → đồng nhất `max-w-7xl` kèm `lg:px-8`, giữ responsive và cấu trúc grid cũ; (2) bề mặt kính/tint (đặc biệt card Tasks) quá nhạt → đậm lên đúng một bậc, nâng chữ phụ `text-slate-500` → `text-slate-600`; chỉ đổi class Tailwind trong khu Portal/PortalGlass.
- Blocked by: —
- Acceptance Criteria: tsc --noEmit / next build / vitest PASS; parity en==vi 951=951, byte check sạch; tự kiểm 1440/1280/820/375 không tràn ngang; commit + push branch trước báo cáo.
- Handoff: Muse rà soát diff; Chủ dự án nghiệm thu bằng mắt; KHÔNG tự review / merge.

---

## FE-028 — Portal visual Bento A+C: kính mờ, hero tiến độ, timeline cột mốc
- Assignee: Frontend (OpenCode — FE dự bị) · Level: L2 · Status: DONE
- Branch: fe/FE-028-portal-visual-bento
- Contract: DEC-028 (hướng UI Portal do chủ dự án duyệt) / docs/UI_GUIDELINES.md
- Progress: Đang triển khai: khoác diện mạo Bento kính mờ emerald cho trang chủ Portal và chi tiết dự án; dashboard có thẻ chào + hero tiến độ tổng quan và lưới dự án nhịp bento; chi tiết có hero kính lớn + timeline cột mốc dọc, giữ nguyên nội dung/hành vi 4 tab Files/Discussion/Approvals/History. Cập nhật skeleton lần tải đầu theo khung mới, kiểm responsive 375/820/desktop. Chỉ đổi diện mạo — không đụng API, luồng dữ liệu, khu nội bộ hay Super Admin.
- Blocked by: —
- Acceptance Criteria: tsc --noEmit / next build / Vitest PASS; JSON en.json+vi.json parse được, parity en==vi, 0 khoá thiếu; tự kiểm 3 cỡ màn hình; byte check sạch; commit đã push lên remote trước khi báo cáo.
- Handoff: Muse rà soát diff; Chủ dự án nghiệm thu bằng mắt; KHÔNG tự review / merge.

---

## FIX-051 — Super Admin follow-ups: i18n VI đầy đủ, ConfirmDialog title, Back link Icon, slug tự sinh
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fix/FIX-051-super-admin-followups
- Contract: DEC-033 / docs/SYSTEM_ADMIN_CONTRACT.md §5
- Progress: S1 dịch toàn bộ namespace SuperAdmin sang tiếng Việt (đóng mục VI pending D5); S2 mở rộng ConfirmDialog option title tuỳ chọn (tương thích ngược), trang chi tiết truyền title/confirmLabel bản địa hoá cho Lock/Unlock; S3 back link dùng Icon chevron-left; S4 slug tự sinh từ tên (bỏ dấu tiếng Việt) + validation client đầy đủ; giấy tờ TASK/CHANGELOG cập nhật.
- Blocked by: FE-027 merged.
- Acceptance Criteria: tsc/next build/vitest PASS; parity en==vi; SuperAdmin VI là tiếng Việt thật; ConfirmDialog mặc định không đổi.
- Handoff: Muse rà soát diff; Chủ dự án nghiệm thu + merge.

## FE-029 — Trang Workspace Settings
- Assignee: Frontend (OpenCode) · Level: L3 · Status: DONE
- Branch: fe/FE-029-workspace-settings
- Contract: DEC-034 / docs/WORKSPACE_SETTINGS_CONTRACT.md
- Progress: BFF routes + lib/settings; trang /settings (general + payment + QR dropzone); hằng số currency/timezone dùng chung; Sidebar kích hoạt; QR hiển thị trên chi tiết hoá đơn nội bộ/Portal; i18n Settings EN+VI.
- Blocked by: BE-017 merged.
- Acceptance Criteria: tsc/build/vitest PASS; form không tràn ở 1440/820/375; upload/reload/delete QR; read-only khi không quyền.
- Handoff: Muse rà soát; Chủ dự án nghiệm thu + merge.

## FIX-055 — Portal không có đường vào trang Hoá đơn
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fix/FIX-055-portal-invoices-nav
- Progress: Thêm nav cố định trên header Portal (Tổng quan/Hoá đơn) + thẻ Hoá đơn luôn hiện ở Dashboard Portal kể cả khi không có hoá đơn chưa trả.
- Blocked by: —
- Acceptance Criteria: tsc/build/vitest PASS; tự kiểm 4 mục bằng mắt.
- Handoff: Muse rà soát; Chủ dự án nghiệm thu + merge.

## BE-016 — System Admin API: guard riêng, quản lý agency, khoá/mở khoá, lệnh tạo tài khoản
- Assignee: Backend (Muse) · Level: L3 · Status: DONE
- Branch: be/BE-016-system-admin-api
- Contract: DEC-033 / docs/SYSTEM_ADMIN_CONTRACT.md
- Progress: Đã triển khai xong (chờ QA-010). Guard `super_admin` (driver sanctum, provider `super_admins`) + ghim guard `sanctum` mặc định vào provider `users` để provider check của Sanctum chặn token chéo bề mặt ở mức 401 cả hai chiều; SuperAdmin dùng HasApiTokens, token chỉ mang ability `super_admin`, agency_id/membership_id để NULL. Đủ 9 endpoint theo contract: /super-admin/auth/login (throttle 5/phút, sai thông tin 401 INVALID_CREDENTIALS) /logout /me /change-password (đúng khuôn nội bộ: CURRENT_PASSWORD_MISMATCH 422, thu hồi các token khác); lệnh Artisan `super-admin:create` tương tác (validate + chống trùng email, không có đường đăng ký công khai); GET /super-admin/agencies phân trang + chi tiết — mỗi agency kèm 4 số đếm (staff/client/project/invoice) tính bằng grouped query trong Tenant::bypass kèm comment lý do, không N+1; POST /super-admin/agencies tạo agency + Owner đầu tiên trong MỘT transaction (slug trùng / email Owner trùng → 422 VALIDATION_FAILED qua FormRequest, rollback toàn bộ, không gửi email); POST lock/unlock — lock ghi locked_by/locked_at (migration thêm 2 cột nullable, không raw SQL), xoá toàn bộ token theo agency_id để thu hồi ngay, unlock xoá metadata và KHÔNG khôi phục token cũ; create/lock/unlock đều ghi Log::info. Kiểm chứng riêng: login Portal vào agency bị khoá đã bị chặn sẵn bởi loginOutcome (AGENCY_LOCKED) — có test xác nhận, không cần sửa code. Test mới tests/Feature/SystemAdmin (17 test): đăng nhập/me/logout/đổi mật khẩu, cross-guard 401 hai chiều + token Super Admin trên route nghiệp vụ, lệnh Artisan, tạo agency (Owner đăng nhập nội bộ được ngay) + trùng slug/email kèm rollback, số đếm khớp fixture, lock chặn cả staff + Portal và thu hồi token đang sống, 404 cho agency không tồn tại, guest 401.
- Blocked by: — (PR contract DEC-033 đã merge ở #139).
- Acceptance Criteria: Đúng 6 tiêu chí nghiệm thu §6 của contract phía backend (mục 1–5 kiểm bằng test/probe API).
- Handoff: OpenCode QA review (QA-010), KHÔNG tự review, KHÔNG merge.

---

## QA-010 — QA BE-016 System Admin API
- Assignee: QA (OpenCode) · Level: L2 · Status: DONE
- Branch: —
- Contract: DEC-033 / docs/SYSTEM_ADMIN_CONTRACT.md
- Progress: Chưa bắt đầu. Rà soát BE-016: diff đúng phạm vi contract; PHPUnit xanh trên SQLite + MySQL 8; probe đối kháng — token nội bộ/Portal gọi API Super Admin → 401 và ngược lại; khoá agency thu hồi token đang sống ngay lập tức; tạo agency lỗi giữa chừng thì rollback toàn bộ (không sót agency không Owner); không tồn tại đường tạo Super Admin công khai.
- Blocked by: BE-016.
- Acceptance Criteria: Báo cáo PASS/FAIL kèm bằng chứng từng probe; giấy tờ + byte check sạch.
- Handoff: Báo cáo về Muse qua chủ dự án, KHÔNG tự sửa code, KHÔNG merge.
QA đã thực hiện và PASS — trạng thái cập nhật tại đóng gói release 1.1.0.

---

## FE-027 — System Admin UI: đăng nhập riêng + quản lý agency
- Assignee: Frontend (OpenCode) · Level: L3 · Status: DONE
- Branch: fe/FE-027-system-admin-ui
- Contract: DEC-033 / docs/SYSTEM_ADMIN_CONTRACT.md §5
- Progress: Đang triển khai (branch fe/FE-027-system-admin-ui): BFF routes + proxy super-admin, lib/super-admin, middleware, layout/login/list/detail/new pages, i18n SuperAdmin.* (EN; VI đã dịch đầy đủ trong FIX-051). Gồm: /super-admin/login (route riêng ngoài app layout); /super-admin/agencies (bảng: tên, slug, trạng thái Active/Locked, 4 số đếm, ngày tạo; bấm cả row vào chi tiết theo DEC-023); /super-admin/agencies/[id] (chi tiết + nút Lock/Unlock kiểu danger §7/§11); /super-admin/agencies/new (form tạo agency + Owner đầu tiên, lỗi inline tại điểm tương tác theo DEC-025, không hiện thông điệp mặc định thô của API). Giao diện EN trước (D5) — khoá i18n vẫn thêm đủ EN; VI bổ sung sau không chặn nghiệm thu.
- Blocked by: QA-010 PASS.
- Acceptance Criteria: Đúng 6 tiêu chí nghiệm thu §6 của contract ở mức thao tác giao diện.
- Handoff: Muse rà soát diff trên commit đã push; Chủ dự án nghiệm thu trực quan + merge.

---

## BE-015 — Chuyển quyền Owner: người chuyển tự động nhận vai trò Admin
- Assignee: Backend (Muse) · Level: L3 · Status: DONE
- Branch: be/BE-015-transfer-grants-admin
- Contract: DEC-032 (sửa DEC-020 / docs/TEAM_CONTRACT.md §8.3)
- Progress: Bổ sung vào transaction của `POST /ownership/transfer`: sau khi gỡ vai trò Owner khỏi membership người chuyển, gắn thêm vai trò Admin cho chính membership đó (syncWithoutDetaching — giữ nguyên các vai trò khác đang có). Phát hiện từ nghiệm thu FE-026 (chủ dự án, 2026-11-30): Owner cũ chỉ có duy nhất vai trò Owner thì sau khi chuyển bị trắng vai trò, mất quyền truy cập gần như toàn bộ hệ thống; Chủ dự án duyệt phương án A — người chuyển tự động thành Admin trong cùng transaction. Mở rộng `OwnerInvarianceTest` thêm 2 test: người chuyển chỉ có Owner → còn đúng [admin]; người chuyển có thêm vai trò khác (project_manager) → [admin, project_manager], không còn Owner.
- Blocked by: —
- Acceptance Criteria: Sau transfer, membership người chuyển có vai trò admin (và giữ các vai trò khác ngoài Owner); người nhận có Owner và giữ vai trò cũ; vẫn đúng bất biến một Owner duy nhất mỗi agency; toàn bộ PHPUnit xanh trên SQLite + MySQL; Pint PASS.
- Handoff: OpenCode QA review, KHÔNG tự review, KHÔNG merge.

---

## FIX-050 — Trang chi tiết member bị khoá bởi danh mục vai trò + chân sidebar in khoá thô khi không có vai trò
- Assignee: Frontend (OpenCode — FE dự bị) · Level: L2 · Status: DONE
- Branch: fix/FIX-050-member-detail-roles-decoupling
- Contract: —
- Progress: Tách `listRoles()` khỏi `Promise.all` tải trang chi tiết member: chỉ gọi khi phiên có `users.roles.manage`; lỗi danh mục hạ cấp xuống dạng chỉ đọc, không Forbidden toàn trang. Chân sidebar chỉ render nhãn vai trò khi có vai trò; AgencySwitcher đã kiểm, không in khoá thô.
- Blocked by: —
- Acceptance Criteria: tsc/build/Vitest xanh; i18n parity; Owner xem chi tiết vẫn sửa vai trò; Team Member xem chi tiết thấy chips chỉ đọc; danh mục lỗi → chỉ đọc.

---

## FIX-048 — Danh mục vai trò lấy từ endpoint, không suy từ thành viên hiện có
- Assignee: Frontend (OpenCode — FE dự bị) · Level: L2 · Status: DONE
- Branch: fe/FE-026-ownership-transfer-ui
- Contract: BE-014 (`GET /api/v1/roles`)
- Progress: Thay cơ chế gom `roles` từ `listUsers` bằng helper `listRoles()` gọi `GET /roles` ở cả trang Lời mời (`team/invitations`) và form vai trò ở chi tiết member (`team/members/[id]`); thêm BFF mỏng `GET /api/roles`. Giữ nguyên các bộ lọc hiển thị hiện hữu (ẩn `agency_owner`; Admin không cấp được `admin`). Agency mới chỉ có Owner vẫn thấy đủ vai trò khi mời.
- Blocked by: BE-014 (merged)
- Acceptance Criteria: tsc/build/Vitest xanh; i18n parity; agency chỉ có Owner mở modal mời thấy đủ vai trò trừ Owner.

---

## FE-026 — Giao diện chuyển quyền Owner
- Assignee: Frontend (OpenCode — FE dự bị) · Level: L2 · Status: DONE
- Branch: fe/FE-026-ownership-transfer-ui
- Contract: BE-010 (`POST /api/v1/ownership/transfer`), DEC-020
- Progress: Thêm BFF mỏng `POST /api/ownership/transfer` + helper `transferOwnership(membershipId)`; section "Chuyển quyền Owner" ở trang chi tiết member (chỉ Owner, member đang hoạt động, không phải chính mình) với nút danger-soft; ConfirmDialog với nội dung ngôn ngữ người dùng; sau thành công logout + redirect `/login?notice=ownership_transferred`. Ánh xạ mã lỗi OWNER_REQUIRED / VALIDATION_FAILED / 404 sang i18n.
- Blocked by: FE-025 (merged), BE-014 (merged)
- Acceptance Criteria: tsc/build/Vitest xanh; i18n parity; section ẩn đúng điều kiện; không để user ở lại trang với 401.

---

## BE-014 — Endpoint danh mục vai trò (GET /roles)
- Assignee: Backend (Muse) · Level: L2 · Status: DONE
- Branch: be/BE-014-roles-catalogue
- Contract: —
- Progress: Thêm `GET /v1/roles` trong nhóm staff (auth:sanctum + ability:app + tenant) trả toàn bộ vai trò toàn cục từ bảng roles (RoleResource: id/key/name, sắp theo id tăng dần = thứ tự seed) — nguồn dữ liệu chuẩn cho modal mời và form vai trò ở chi tiết member, thay cách FE tự gom vai trò từ danh sách member hiện có (agency mới chỉ có Owner thì gom được 0 vai trò chọn được, không mời nổi thành viên đầu tiên). Quyền truy cập: membership hiện tại phải có `invitations.manage` HOẶC `users.roles.manage`; middleware `permission:` chỉ nhận một key nên RoleController tự kiểm tra either và ném AuthorizationException (vẫn ra shape 403 FORBIDDEN chuẩn). Lưu ý dữ kiện: RoleSeeder chỉ seed 6 vai trò nội bộ (agency_owner, admin, sales_manager, project_manager, team_member, accountant) — client KHÔNG phải một role (là loại membership, DEC-018) nên danh mục có 6 mục. Thêm `RolesCatalogueTest` (6 test: Owner nhận đủ 6 vai trò đúng thứ tự seed; membership chỉ có một trong hai quyền vẫn xem được — không role gốc nào tách riêng hai quyền này nên test thu hẹp danh sách quyền của một role gốc qua config để kiểm nhánh either; Team Member không có quyền nào → 403 FORBIDDEN; token Portal → 403; guest → 401).
- Blocked by: —
- Acceptance Criteria: GET /roles với Owner → 200 + đủ vai trò theo thứ tự seed; chỉ có một trong hai quyền (invitations.manage / users.roles.manage) → 200; không có quyền nào → 403 FORBIDDEN; token Portal → 403; guest → 401; toàn bộ PHPUnit xanh trên SQLite + MySQL; Pint PASS.
- Handoff: OpenCode QA review, KHÔNG tự review, KHÔNG merge. FE theo sau là FIX-048 (modal mời + form vai trò ở chi tiết member chuyển sang dùng endpoint này) — phụ thuộc BE-014 merge.

---

## BE-013 — Endpoint cập nhật locale theo tài khoản (PATCH /auth/profile + bản Portal)
- Assignee: Backend (Muse) · Level: L2 · Status: DONE
- Branch: be/BE-013-profile-locale
- Contract: DEC-031
- Progress: Thêm `PATCH /v1/auth/profile` (staff) và `PATCH /v1/portal/auth/profile` (Portal) — endpoint cấp danh tính (identity-level, không qua tenant middleware, cùng vị trí với logout trong nhóm ability tương ứng) nhận `{ locale }`, validate theo nguồn sự thật locale hiện có (`Rule::in(['en', 'vi'])` như SetApiLocale và các FormRequest khác, sai → 422 VALIDATION_FAILED), ghi vào `users.locale` của chính người gọi và trả identity payload đúng khuôn login (`identityPayload` của từng bề mặt). Guard ability của nhóm route chặn sẵn token `select` / `invitation` và token khác bề mặt bằng 403. Thêm `ProfileLocaleTest` (7 test: staff cập nhật + thông điệp API sau đó theo locale mới, Portal cập nhật, locale sai/thiếu → 422, guest → 401, token chéo bề mặt → 403, token select/invitation → 403). Toàn bộ PHPUnit 252 test / 1526 assertions xanh trên SQLite + MySQL 8; Pint PASS.
- Blocked by: —
- Acceptance Criteria: PATCH locale hợp lệ → 200 + locale được lưu + response đúng khuôn identity payload; locale không hỗ trợ hoặc thiếu → 422 VALIDATION_FAILED; token phạm vi hẹp (select/invitation) và token khác bề mặt bị chặn 403; toàn bộ PHPUnit xanh trên SQLite + MySQL; Pint PASS.
- Handoff: OpenCode QA review, KHÔNG tự review, KHÔNG merge. FE-025 (toggle ghi xuyên + đăng nhập áp locale đã lưu) soạn prompt sau khi BE-013 merge.

---

## FIX-045 — Email lời mời chịu lỗi transport (không 500 thao tác chính)
- Assignee: Backend (Muse) · Level: L2 · Status: DONE
- Branch: fix/FIX-045-invitation-mail-resilience
- Progress: Bọc try/catch quanh điểm gửi mail dùng chung `InvitationController::sendMail` (áp cho cả store + resend) và điểm gửi inline trong `ClientPortalAccountController::store` (cấp Portal qua lời mời): lỗi transport bị nuốt + ghi `Log::warning` kèm invitation_id/recipient/error theo mẫu Notifier; thao tác chính trả response thành công như cũ, lời mời giữ trạng thái pending để gửi lại khi mail hồi phục. Thêm `InvitationMailResilienceTest` (3 test: store staff, resend, portal grant — mail hỏng vẫn 201/200 và lời mời tồn tại ở trạng thái pending).
- Blocked by: —
- Acceptance Criteria: Gửi lời mời / gửi lại / cấp Portal khi mail transport hỏng vẫn trả response thành công và lời mời tồn tại; toàn bộ PHPUnit xanh trên SQLite + MySQL; Pint PASS.
- Handoff: OpenCode QA review, KHÔNG tự review, KHÔNG merge.

---

## FIX-044 — Gửi hoá đơn từ danh sách bị chặn sai + vị trí báo lỗi (Nhóm 8, vòng cuối)
- Assignee: Frontend (Muse thay vai theo convention 2026-11-23) · Level: L2 · Status: DONE
- Branch: fix/FIX-044-invoice-send-list-fix
- Nguồn: nghiệm thu vòng cuối của chủ dự án (2026-11-28): FIX-043 đạt 3/4, mục Invoices chưa đạt. Nguyên nhân gốc tìm thấy khi chủ dự án chất vấn: trang danh sách Invoices có bước kiểm tra trước phía client dựa vào `invoice.items`, nhưng API danh sách (`InvoiceController::index`) KHÔNG nạp items (chỉ `client/project/agency`; `InvoiceResource` chỉ xuất items khi đã nạp — vốn chỉ có ở trang chi tiết) → `items` rỗng với MỌI dòng → bước kiểm tra chặn Send của mọi hoá đơn ngay tại client, API không bao giờ được gọi; trang chi tiết gọi thẳng API (API đếm items thật trong DB) nên gửi bình thường. FIX-043 mới sửa lớp hiển thị nên chưa chạm tới lỗi này. Chủ dự án chốt thêm quy ước: lỗi thao tác ở trang danh sách hiện ở vùng báo lỗi PHÍA TRÊN bảng, không inline trong dòng/bảng (gây xê dịch UI).
- Nội dung: (1) bỏ hẳn bước kiểm tra items phía client ở danh sách — API là nguồn sự thật duy nhất; (2) xoá cơ chế inlineErrors trong bảng/thẻ — lỗi Send/Cancel/Delete hiện ở vùng lỗi đầu trang, map theo mã lỗi sang thông điệp bản địa hoá (INVOICE_EMPTY, INVOICE_NOT_EDITABLE, CANNOT_CANCEL_INVOICE, CANNOT_DELETE_INVOICE), fallback dùng khóa *Failed bản địa hoá; (3) trang chi tiết hoá đơn: các catch Send/Cancel/Delete (và load/xoá payment/PDF) cũng map mã lỗi/fallback bản địa hoá thay vì để lọt message thô của API.
- Acceptance Criteria: tsc/build/Vitest xanh; i18n parity + quét khóa lơ lửng bản đúng NONE missing (không thêm khóa mới — dùng lại Finance.errors hiện có); Chủ dự án kiểm lại: Send từ danh sách chạy được với hoá đơn có dòng hàng; hoá đơn trống thật thì lỗi bản địa hoá hiện phía trên bảng, bảng không xê dịch.

## FIX-043 — Sửa nghiệm thu Nhóm 8 vòng 1 (raw error code ở Invoices, Reports)
- Assignee: Frontend (Muse thay vai theo convention 2026-11-23) · Level: L2 · Status: DONE
- Branch: fix/FIX-043-group8-acceptance-fixes
- Nguồn: nghiệm thu Nhóm 8 vòng 1 của chủ dự án (2026-11-28, đạt 90%) — 4 mục: (1) danh sách Invoices hiện lỗi dạng `INVOICE_EMPTY: <message>` (rò mã lỗi thô trước thông điệp đã bản địa hoá ở cả desktop + mobile; nhánh API của Send và fallback Delete/Cancel còn để lộ message thô của API); (2) Reports tab Revenue chọn From sau To thì hiện message validation tiếng Anh chung chung của API; (3) mở thẳng `/reports?tab=clients` vẫn vào tab Revenue (tab khởi tạo bị chốt trước khi session/quyền tải xong); (4) card mobile ở tab Projects của Reports tràn ngang (thiếu `min-w-0` ở card + hàng tiêu đề như card trang Projects; tab Clients cùng khuôn nên sửa luôn).
- Nội dung: bỏ tiền tố mã lỗi khi render inline error ở Invoices + map INVOICE_EMPTY ở nhánh catch của Send + fallback bản địa hoá cho Delete/Cancel; Reports — chặn From > To và khoảng > 24 tháng ngay phía client với thông điệp cụ thể đã bản địa hoá (khóa mới `Reports.revenue.errors.fromAfterTo` / `rangeTooLong`), 422 từ server cũng hiện bản địa hoá; khởi tạo tab Reports sau khi session sẵn sàng để tôn trọng `?tab=`; bổ sung `min-w-0`/`shrink-0` cho card mobile Projects + Clients của Reports.
- Acceptance Criteria: tsc/build/Vitest xanh; i18n parity + quét khóa lơ lửng bản đúng NONE missing; Chủ dự án nghiệm thu nhanh vòng cuối trên 4 điểm đã sửa.

## FIX-042 — Sửa findings QA-009 vòng 1 cho BE-012 (Nhóm 8)
- Assignee: Backend (Muse) · Level: L2 · Status: DONE
- Branch: fix/FIX-042-analytics-qa-fixes
- Contract: docs/ANALYTICS_CONTRACT.md (DEC-029)
- Progress: QA-009 vòng 1 kết luận FAIL với 2 finding blocking; task này sửa cả hai, kèm finding non-blocking N1 và các test còn thiếu theo §7 của hợp đồng. (B1) Tràn tháng Carbon: phép cộng/trừ tháng chưa neo `startOfMonth()` tại AnalyticsController (biên tháng này/tháng trước của section sales; cửa sổ 6 tháng của section finance) và ReportController (cửa sổ mặc định của báo cáo doanh thu) khiến ngày 29–31 tràn sang tháng sai — cửa sổ 6 tháng co còn 5 tháng và overview trả 500 vì thiếu phần tử series; nay neo `startOfMonth()` trước mọi phép dịch tháng, kèm test travelTo tại 2026-01-31, 2026-03-31, 2026-07-31 cho cả overview và cửa sổ mặc định của revenue report. (B2) `/reports/projects` chưa áp phạm vi dữ liệu: Team Member nhận toàn bộ dự án kèm budget/invoiced/collected của agency; nay áp scope `visibleTo` như danh sách dự án (DEC-016), eager-load thêm quan hệ `agency` cho resource (khử N+1 ở is_overdue), kèm test hai chiều — Team Member chỉ thấy dự án mình tham gia, Owner thấy tất cả. (N1) collected tại báo cáo clients từng loại payment trên invoice cancelled, lệch định nghĩa §2; nay bỏ bộ lọc trạng thái invoice để khớp RevenueReport, kèm test biên dựng bằng factory (trạng thái cancelled-có-payment không tạo được qua API theo FINANCE_CONTRACT §4.3). Bổ sung test còn thiếu: Portal token (ability `portal`) gọi overview và một endpoint reports bị 403. Cần QA-009 rà soát lại vòng 2 trên PR của task này mới tính là PASS.
- Acceptance Criteria: PHPUnit xanh trên SQLite và MySQL 8, gồm các test mới (biên tràn tháng 29–31, phạm vi `/reports/projects`, nhất quán collected với invoice cancelled có payment, Portal token 403); Pint sạch trên các file chạm vào.
- Handoff: Mở PR ghi rõ số test; QA-009 vòng 2 rà soát trên PR này.
## FIX-041 — Chip trạng thái Portal + nền mềm cho comment và thành viên (UI)
- Assignee: Frontend (Muse thay vai FE theo convention 2026-11-23) · Level: L2 · Status: DONE
- Branch: fix/FIX-041-soft-ui-chips
- Progress: Theo rà soát của chủ dự án: (1) chip trạng thái ở section Tài khoản Portal (chi tiết khách hàng) đang dùng màu trơn `border-border` cho cả hai trạng thái — đổi sang màu ngữ nghĩa dùng chung `statusBadgeClass` (active = xanh lá mềm, inactive = đỏ mềm như bản đồ màu hiện có); (2) comment trong chi tiết công việc còn viền lồng viền và thiếu avatar — bỏ viền từng comment, dùng một nền mềm thống nhất `bg-muted/50` cho mọi comment (chủ dự án chốt: không tô màu theo từng người vì Owner/Admin/PM cùng comment sẽ rối), thêm Avatar + tên người comment và ngày cạnh tên; (3) tương tự ở danh sách thành viên trong chi tiết Nhóm: bỏ viền từng dòng, nền mềm `bg-muted/50`, thêm Avatar + tên/email, nút Gỡ thành viên đổi từ chữ đỏ trơn sang nút danger-soft (nền đỏ nhạt, viền đỏ, chữ đỏ đậm, icon x) đúng quy tắc nút nguy hiểm.
- Acceptance Criteria: tsc/build/Vitest xanh, i18n parity giữ nguyên (không thêm khoá); Chủ dự án nghiệm thu trực quan.
- Handoff: Mở PR, chờ chủ dự án merge (QA-009 đang chạy độc lập trên BE-012, không liên quan).

## BE-012 — Analytics & Reporting API (Nhóm 8)
- Assignee: Backend (Muse) · Level: L3 · Status: DONE
- Branch: be/BE-012-analytics-api
- Contract: docs/ANALYTICS_CONTRACT.md (DEC-029)
- Progress: Đã triển khai xong cả 5 endpoint theo hợp đồng, chờ QA-009 rà soát: `GET /analytics/overview` (payload theo section sales/projects/finance, section không có quyền thì bỏ hẳn khỏi payload; khi không có section nào thì chỉ trả section `personal` với số task của chính mình), `GET /reports/revenue` (theo tháng, lọc khoảng ngày, mặc định 6 tháng, tối đa 24 tháng), `GET /reports/projects` (tiến độ %, quá hạn, đã thu so với ngân sách — dùng lại phép tính của ProjectResource qua các method trên model Project), `GET /reports/clients` (doanh thu theo client), `GET /reports/revenue/export` (CSV phía server, cùng một đường truy vấn `App\Support\RevenueReport` với báo cáo JSON và section finance của overview). Định nghĩa doanh thu theo §2 của hợp đồng: đã thu theo `payments.paid_on`, đã xuất hoá đơn trừ cancelled (draft vẫn tính theo §7), công nợ là snapshot trên invoice Sent/Overdue; không thêm khoá quyền mới, không cache, không migration. Test: 15 test mới trong `tests/Feature/Analytics/`; toàn bộ suite 228 test PASS trên cả SQLite và MySQL 8 (1377 assertions), `migrate:fresh` sạch trên MySQL, Pint sạch. Hai điểm kỹ thuật đáng lưu ý: (1) section được quyết bằng `hasPermission` đúng §4 của hợp đồng, và phạm vi của section `projects` đi theo phạm vi dữ liệu của vai trò (điểm mở về Team Member đã được chủ dự án chốt theo bản bổ sung DEC-029 ngày 2026-11-28): section mang trường `scope` — người xem không bị giới hạn (cơ sở `Project::scopeVisibleTo`) nhận `scope: "agency"` với số liệu toàn agency, Team Member nhận section projects với `scope: "mine"`, mọi con số chỉ tính trên các dự án mình là thành viên (`project_members`); chỉ membership không có cả ba quyền xem mới rơi vào `personal`; (2) lỗi validation của khoảng ngày đi qua ValidationException nên mang mã chuẩn của hệ thống là `VALIDATION_FAILED` (hợp đồng viết `VALIDATION_ERROR` nhưng ghi chú "standard shape" — shape và HTTP 422 giữ nguyên).
- Acceptance Criteria: PHPUnit xanh trên SQLite và MySQL 8, gồm test: bỏ section theo từng tập quyền, trường hợp chỉ có `personal`, biên tháng theo múi giờ agency khác UTC, delta null khi tháng trước bằng 0, nội dung CSV (header, tháng điền 0, dòng total), 403 trên các endpoint reports, cô lập cross-tenant. Pint sạch.
- Handoff: Mở PR, ghi rõ số test; QA-009 rà soát sau khi PR mở.

## QA-009 — Rà soát BE-012 Analytics & Reporting (Nhóm 8)
- Assignee: QA Review & Tester (OpenCode) · Level: L2 · Status: DONE
- Branch: qa/QA-009-analytics-review
- Contract: docs/ANALYTICS_CONTRACT.md (DEC-029)
- Progress: ⏸ chờ BE-012 mở PR. Rà soát độc lập theo hợp đồng: đối chiếu định nghĩa số liệu §2 với code (đặc biệt: draft được tính vào invoiced là hành vi đã tài liệu hoá, không phải bug), section bị bỏ theo quyền, `personal` chỉ xuất hiện khi không có section thật nào, CSV khớp số liệu JSON trên cùng dữ liệu, cô lập tenant.
- Acceptance Criteria: Báo cáo PASS/FAIL có bằng chứng (test tự chạy lại trên SQLite + MySQL, kiểm tra tay bằng curl với các tài khoản demo khác vai trò); mọi finding phân loại blocking / non-blocking rõ ràng.
- Handoff: PASS là điều kiện để soạn prompt FE-024.

## FE-024 — Dashboard số liệu + trang Reports (Nhóm 8)
- Assignee: Frontend (OpenCode; Muse thay vai khi cần theo convention 2026-11-23) · Level: L3 · Status: DONE
- Branch: fe/FE-024-analytics-ui
- Contract: docs/ANALYTICS_CONTRACT.md (DEC-029)
- Progress: ✅ FE-024 implemented: dashboard sections from /analytics/overview (sales/projects/finance/personal), CSS bar chart, /reports with 3 tabs, Revenue/Projects/Clients reports, CSV export via BFF, nav item Reports, i18n EN+VI. tsc/build/Vitest pass.
  (legacy note) ⏸ chờ BE-012 merge + QA-009 PASS. Phạm vi: `/dashboard` thành dashboard số liệu (header chào gọn, thẻ số liệu + biểu đồ cột CSS vẽ tay cho chuỗi 6 tháng, section nào API không trả thì không render, skeleton đúng khuôn lưới thẻ); trang `/reports` (mục Reports ở sidebar) với 3 tab Revenue / Projects / Clients — tab nào 403 thì ẩn, không tab nào dùng được thì hiện trạng thái Forbidden dùng chung; tab Revenue có lọc khoảng ngày + nút xuất CSV; mọi chuỗi qua i18n EN + VI (namespace `Analytics` / `Reports`), trạng thái project hiển thị bằng chip đã bản địa hoá như hiện tại.
- Acceptance Criteria: tsc/build/Vitest xanh, i18n parity và quét khoá lơ lửng (bản quét đúng, khớp cả lời gọi có tham số) không thiếu khoá; đối chiếu UI_GUIDELINES (một cấp viền, chip một dòng, nút có icon dẫn đầu, skeleton §9); nghiệm thu trực quan của chủ dự án trên dữ liệu demo.
- Handoff: Mở PR kèm ảnh chụp các section theo từng vai trò (Owner, Sales, PM, Accountant, Member) để chủ dự án đối chiếu phân quyền bằng mắt.

## FIX-040 — Bố cục header chi tiết & căn hàng icon thao tác (Nhóm 7)
- Assignee: Frontend (Muse thay vai FE theo convention 2026-11-23) · Level: L3 · Status: DONE
- Branch: fix/FIX-040-detail-actions-layout
- Progress: Theo feedback nghiệm thu của chủ dự án trên FIX-039: (1) dòng Milestone: khối tên thành flex-1 và cụm mắt + kebab gom về cạnh phải trong một flex chung, nút mắt dùng đúng khuôn nút của ActionMenu (p-1.5, icon 16px) — hết cảnh icon Eye trôi giữa card do justify-between; (2) trang chi tiết công việc bỏ hẳn kebab ở header (dropdown chỉ dành cho row/card dữ liệu) — thao tác hiện đầy đủ thành nút: nút bật/tắt hiển thị Portal (icon + nhãn theo trạng thái) và nút Xoá danger-soft (nền đỏ nhạt, viền đỏ, chữ đỏ đậm, icon thùng rác); header xếp lại theo tầng: hàng nút Quay lại, hàng tiêu đề + chip trạng thái, hàng nút thao tác — hết vỡ bố cục mobile; (3) dòng file ở Portal Section: nút mắt và nút ba chấm nằm chung một flex items-center, nút mắt dùng đúng khuôn p-1.5 như nút mở menu nên hai icon ngang hàng tuyệt đối trên desktop (mobile giữ nguyên như FIX-039); (4) hai quy ước mới của chủ dự án ghi vào UI_GUIDELINES §14 (đối xứng thao tác row/card ↔ chi tiết, chi tiết hiện nút đầy đủ) và §15 (nút Back ở trang chi tiết chỉ là nút dạng chữ) — đồng thời chuẩn hoá ngay các nút Back còn dạng hộp viền theo §15: chi tiết thành viên, chi tiết nhóm, chi tiết công việc, form hoá đơn (các trang chi tiết còn lại đã là nút chữ).
- Blocked by: —
- Acceptance Criteria: Icon Eye ở Milestone dính cạnh phải cùng kebab; header chi tiết công việc hiển thị đủ nút thao tác, mobile không vỡ; icon Eye ở dòng file ngang hàng với nút ba chấm trên desktop.
- Handoff: Muse tự làm theo convention thay vai FE; Chủ dự án nghiệm thu trực quan + merge, Muse không tự merge.

---
## FIX-039 — Đồng bộ trạng thái hiển thị Portal & thẻ card mobile (Nhóm 7)
- Assignee: Frontend (Muse thay vai FE theo convention 2026-11-23) · Level: L3 · Status: DONE
- Branch: fix/FIX-039-visibility-sync
- Progress: Theo feedback nghiệm thu cuối của chủ dự án trên FIX-038: (1) thêm khoá `Projects.portal.clientHidden` EN+VI — chip trạng thái Portal hết lệch icon/nhãn (trước đây trạng thái ẩn hiện "—"); nhãn mục bật/tắt trong mọi dropdown nay theo trạng thái (đang hiện → "Ẩn trên Portal" + icon eye-off, đang ẩn → "Hiển thị trên Portal" + icon eye); (2) thẻ công việc mobile sắp xếp lại theo khuôn dòng file của Portal Section — tiêu đề, dòng meta avatar + tên người được gán đậm + hạn, hàng chip gọn bên dưới; bảng desktop giữ nguyên; (3) trang chi tiết công việc thêm chip trạng thái hiển thị Portal cạnh tiêu đề, bên cạnh kebab đã có từ FIX-038; (4) dòng file ở Portal Section: nhãn trạng thái luôn hiển thị kèm icon đồng bộ, nút mắt chỉ còn ở desktop (lg+), trên mobile thao tác ẩn/hiện nằm trong dropdown; (5) rà soát toàn bộ dropdown menu theo yêu cầu chủ dự án — menu thao tác của danh sách Hoá đơn (buildActions động theo trạng thái) là nơi duy nhất còn thiếu icon: bổ sung eye/send/x/trash-2/download cho Xem/Gửi/Huỷ/Xoá/Tải PDF; các menu còn lại đã có đủ icon từ FIX-037.
- Blocked by: —
- Acceptance Criteria: Chip Portal ở card task mobile và dòng file luôn khớp icon + nhãn với trạng thái thật; dropdown bật/tắt ghi rõ hành động theo trạng thái; chi tiết công việc thấy trạng thái Portal ngay ở header; mobile không còn nút mắt lệch hàng ở tab File.
- Handoff: Muse tự làm theo convention thay vai FE; Chủ dự án nghiệm thu trực quan + merge, Muse không tự merge.

---
## FIX-038 — Hoàn thiện nghiệm thu vòng 2 (Nhóm 7) + phân trang danh sách
- Assignee: Frontend (Muse thay vai FE theo convention 2026-11-23) · Level: L3 · Status: DONE
- Branch: fix/FIX-038-acceptance-polish
- Progress: Ba điểm nghiệm thu vòng 2 của chủ dự án: (1) trang chi tiết công việc có đủ thao tác như row bên ngoài (menu kebab ở header: bật/tắt hiển thị Portal + Xoá, gate theo can_act + quyền tasks.update/tasks.delete); (2) tab File ở mobile hết vỡ layout — tên file truncate trong cột min-w-0, tên người tải font-semibold, thao tác Tải xuống/Xoá đưa vào menu dropdown, nút mắt ẩn/hiện Portal giữ nguyên trên card (áp dụng cả Portal); (3) tab Phê duyệt bỏ lồng viền — form tạo chuyển nền mềm bg-muted/30, danh sách phê duyệt chuyển divide-y không khung. Cộng yêu cầu bổ sung của chủ dự án: phân trang đầy đủ cho các danh sách — Clients/Members/Teams/Invitations có Pagination hoàn chỉnh (helper Page-variant trả meta, reset về trang 1 khi đổi bộ lọc), bảng Kanban Leads tải per_page=100 (board gom theo stage nên không dùng page controls), toàn bộ danh sách con (tasks, milestones, files/comments/approvals/history ở cả hai phía, checklist, task comments, contacts, notes, activities, payments, portal invoices, tags, directory users) tải per_page=100 thay vì bị cắt ở mặc định 15 của API.
- Blocked by: —
- Acceptance Criteria: Chi tiết công việc có kebab Xoá + ẩn/hiện Portal; tab File hiển thị đúng ở 375px ở cả hai phía; tab Phê duyệt không còn viền lồng; Clients/Members/Teams/Invitations chuyển trang được và không mất bản ghi sau trang 1; không còn danh sách nào bị cắt ở 15 bản ghi.
- Handoff: Muse tự làm theo convention thay vai FE; Chủ dự án nghiệm thu trực quan + merge, Muse không tự merge.

---
## FIX-049 — Ngôn ngữ đã lưu thua cuộc đua điều hướng sau đăng nhập
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fix/FIX-049-stored-locale-navigation
- Nguyên nhân gốc: applyStoredLocale fires router.replace locale inside login context, then form login fires router.replace(target) without locale → second wins; nothing reapplies saved locale after landing.
- Progress: S1 — LoginForm/PortalLoginForm pass locale from login payload on post-login replace; select-agency passes locale from returned session; keep applyStoredLocale; added loginNavOptions helper + test. S2 — test for navigation options.
- Blocked by: FE-025 (PR #132 merged 6994b4b)
- Acceptance Criteria: TH1/TH2 correct; locale source documented; no behavior break; tsc/build/vitest PASS.
- Handoff: Muse review + open PR; Chủ dự án retests TH1/TH2. KHÔNG tự merge.

---

## FE-025 — Ngôn ngữ đi theo tài khoản (persist locale + apply on session start)
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fe/FE-025-locale-persistence
- Progress: S1 — BFF PATCH profile routes + updateProfileLocale helpers; S2 — LanguageToggle ghi xuyên khi có session; S3 — auth context áp locale đã lưu khi session set.
- Blocked by: BE-013 (PR #131 merged)
- Acceptance Criteria: toggle ghi về account; login/khôi phục session áp locale đã lưu; chỉ replace khi khác; giữ pathname+query; không phá accept/returnTo; unauth không áp; tsc/build/vitest PASS.
- Handoff: Muse review, KHÔNG tự review, KHÔNG merge, KHÔNG mở PR.

---

## FIX-047 — Portal accept refetch dứt điểm (refetch invitation preview sau login nhúng)
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fe/FIX-047-portal-accept-refetch
- Progress: S1 — thêm prop onInvitationLogin cho LoginForm/PortalLoginForm, gọi trong nhánh invitationOnly; trang accept Portal + nội bộ tăng refreshKey và đưa vào deps của effect fetch preview. S2 — sửa interpolation subtitle Portal accept (truyền agency từ preview).
- Blocked by: —
- Acceptance Criteria: Portal accept tự chuyển trạng thái sau login nhúng; subtitle không hiện thô; tsc/build/vitest PASS; parity i18n; JSON parse OK.
- Handoff: Muse review, KHÔNG tự review, KHÔNG merge, KHÔNG mở PR.

---

## FIX-046 — Post-acceptance fixes (Portal accept state, localized validation, login trim, invite pending state)
- Assignee: Frontend (OpenCode) · Level: L2 · Status: DONE
- Branch: fe/FIX-046-acceptance-followups
- Progress: Đang thực hiện S1–S4: (1) Portal accept auto-refetch on session change, (2) localized validation errors + Common.errors.validationFailed, (3) trim email/password on login, (4) invite modal pending state.
- Blocked by: —
- Acceptance Criteria: Portal accept tự chuyển trạng thái sau login; lỗi validation bản địa hoá; login trim khoảng trắng; nút mời có pending state; tsc/build/vitest PASS; parity i18n.
- Handoff: Muse review, KHÔNG tự review, KHÔNG merge, KHÔNG mở PR.

---

## FIX-037 — Polish UI Portal & icon hệ thống (Nhóm 7)
- Assignee: Frontend (OpenCode) · Level: L3 · Status: DONE
- Branch: fix/FIX-037-portal-ui-polish
- Progress: Đang thực hiện S1–S10: (1) Thêm Portal.tasksDone, (2) Approval card status chip + response block, (3) Discussion tab avatar + tên thật + tông nền, (4) History tab avatar + tên + fix "đã đã" + truncate, (5) Files tab dropzone + icon + uploader, (6) Section description, (7) Mobile toggle visibility, (8) Icon send, (9) Icon sweep, (10) Paperwork.
- Blocked by: —
- Acceptance Criteria: Approval card có chip trạng thái màu + khối phản hồi; Discussion/History dùng avatar + tên thật; Files có dropzone + icon + uploader; section description; mobile toggle; icon send; system-wide icon sweep; parity i18n.
- Handoff: Muse review, Không tự review, KHÔNG merge, KHÔNG mở PR.

---

## FIX-036 — Sửa lỗi nghiệm thu Nhóm 7 vòng 1
- Assignee: Frontend (OpenCode) · Level: L3 · Status: DONE
- Branch: fix/FIX-036-portal-acceptance-fixes
- Progress: Đang thực hiện các sửa S1–S5: (1) Hợp nhất route slug BFF Portal, (2) Bổ sung khoá i18n thiếu, (3) Sửa responsive section Client Portal, (4) Fix card team name ellipsis, (5) Quy ước nút mobile center. Kiểm chứng: tsc PASS, next build PASS, vitest PASS, i18n EN=VI, byte-check, manual 375px check.
- Blocked by: —
- Acceptance Criteria: Không còn cặp thư mục dynamic segment đồng tên, đủ 20 khoá i18n EN+VI, section Client Portal không tràn ngang 375px, tên nhóm ellipsis 1 dòng, nút full-width mobile có label centered, quy ước ghi trong UI_GUIDELINES.
- Handoff: Muse review, Không tự review, KHÔNG merge, KHÔNG mở PR.

---

## DOC-001 — Bootstrap repository documents & conventions
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: — (bootstrap trực tiếp lên `main` một lần duy nhất, xem DEC-007) · PR: —
- Blocked by: —
- Acceptance Criteria: 5 file bắt buộc (VERSION.md, TASK.md, CHANGELOG.md, README.md, DECISIONS.md) có mặt ở root với nội dung đã chốt; tài liệu Quy ước / Stack / Scope / RBAC-i18n nằm trong `docs/`; repo đọc lại được trên GitHub sau khi đẩy.
- Progress: Hoàn thành và đẩy lên `main` ngày 2026-11-20 (commit 05aa5b1), đã đọc lại xác minh trên GitHub. Chờ OpenCode review theo QA-001.
- Handoff: Sau khi xong, OpenCode review theo QA-001.

---
- Đóng task: DONE 2026-11-21 — QA PASS toàn phần, đóng cùng release 0.2.0 (OpenCode theo thẩm quyền QA).

## BE-001 — Monorepo foundation & Docker Compose
- Assignee: Muse · Level: L3 · Status: IN_REVIEW
- Branch: be/BE-001-monorepo-docker · PR: #1 (đã merge)
- Blocked by: DOC-001
- Acceptance Criteria: Cấu trúc `apps/`, `packages/contracts/`, `tests/e2e/`, `docs/`; `docker-compose.yml` ở root chạy được các service api/web/mysql/redis/mailpit/minio trên máy sạch; `.gitignore` + `.editorconfig` đầy đủ cho Laravel + Next.js.
- Progress: Muse bắt đầu 2026-11-20: đã soạn docker-compose.yml (api/web/mysql/redis/mailpit/minio), Dockerfile cho api (PHP 8.3) và web (Node 20), README cho packages/contracts và tests/e2e, .env.example + Makefile ở root. Chưa kiểm chứng chạy Docker thật (môi trường của Muse không có Docker) — cần OpenCode/chủ dự án chạy `docker compose up` kiểm chứng ở bước review.
- Handoff: —

---

## BE-002 — Initialize Laravel API & health endpoint
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: be/BE-002-laravel-api-init · PR: #2 (đã merge)
- Blocked by: BE-001
- Acceptance Criteria: Laravel chạy ở `apps/api` trong Docker; `.env.example` không chứa secret thật; endpoint `GET /api/v1/health` trả về format response chuẩn đã thống nhất; Pint + PHPUnit/Pest chạy được.
- Progress: Muse hoàn thành 2026-11-20: Laravel v12.73.0 (ghim đúng ^12.0 theo DEC-001), đã cài Sanctum API scaffolding, HealthController + test riêng. Kiểm chứng tại máy Muse: `php artisan test` 3 passed, HTTP thật tới `/api/v1/health` trả 200 đúng format `{data:{status,service,version,timestamp}}`, Pint PASS. Chưa kiểm chứng qua Docker (môi trường Muse không có Docker) — kiểm chứng ở bước review.
- Handoff: —

---

## FE-001 — Initialize Next.js web app & i18n EN/VI
- Assignee: Google Antigravity · Level: L2 · Status: IN_REVIEW
- Branch: fe/FE-001-nextjs-init · PR: #3 (đã merge)
- Blocked by: BE-001
- Acceptance Criteria: Next.js (App Router) + TypeScript strict ở `apps/web`; Tailwind CSS + shadcn/ui; `next-intl` với `en.json`/`vi.json` chuyển được EN ↔ VI ở trang khung; không có chuỗi hiển thị viết cứng trong component.
- Progress: Khung khởi tạo do Muse dựng theo kế hoạch khởi tạo (2026-11-20), Antigravity tiếp quản từ đây: Next.js 15 + TypeScript strict + Tailwind v4 + next-intl, routing theo locale (en mặc định, vi đầy đủ), trang chủ dùng 100% chuỗi dịch từ `messages/`. Kiểm chứng tại máy Muse: `npm install` OK, `tsc --noEmit` không lỗi, `next build` thành công, sinh đủ trang `/en` và `/vi`. Chưa có `pnpm-lock.yaml` (máy Muse không có pnpm) — sinh khi `pnpm install` lần đầu/Docker build. shadcn/ui + TanStack Query + RHF/Zod thêm ở các task màn hình đầu tiên. (Ghi chú minh bạch: bản ghi Progress này lẽ ra nằm trong PR #3 nhưng bị sót do lỗi khớp chuỗi khi Muse cập nhật file — bổ sung tại PR tài liệu BE-003.)
- Handoff: Khung khởi tạo có thể do Muse dựng ở bước bootstrap theo kế hoạch khởi tạo; Antigravity tiếp quản và hoàn thiện.

---

## QA-001 — Review bootstrap, conventions & repository structure
- Assignee: OpenCode · Level: L1 · Status: DONE
- Branch: qa/QA-001-bootstrap-review · PR: #5 (chờ Muse review/merge — G.3)
- Blocked by: DOC-001
- Acceptance Criteria: Kiểm tra 5 file bắt buộc đúng quy ước (VERSION.md đúng 1 dòng; TASK.md theo ID; quyền ghi từng file); kiểm tra tài liệu trong `docs/` khớp các quyết định DEC-001 → DEC-007; báo cáo kết quả trong task này.
- Progress: OpenCode review ngày 2026-11-20 tại commit `7432ccd` (main). **Kết luận: PASS, không có blocker cho DOC-001** — phạm vi mở rộng theo chỉ đạo của chủ dự án: DEC-001 → DEC-008 (AC gốc ghi đến DEC-007).
  - 5 file bắt buộc: `VERSION.md` đúng 1 dòng `0.1.0`, không tiêu đề/ngày/ghi chú, đúng chủ ghi OpenCode ✅ · `TASK.md` theo danh sách Task ID (9 mục + Inbox), mỗi mục đủ Assignee/Level/Status/Branch/Blocked by/AC/Progress/Handoff, quyền ghi đúng F.2 ✅ · `CHANGELOG.md` đúng Keep a Changelog, có `[Unreleased]` với 3 tiểu mục cố định, append-only ✅ · `README.md` (EN, DEC-006) + `README.vi.md` có link chéo đầy đủ ✅ · `DECISIONS.md` có DEC-001 → DEC-008, append-only, đúng chủ ghi chủ dự án + Muse (QA chỉ đọc, không sửa) ✅.
  - `docs/` khớp quyết định: `STACK.md` ↔ DEC-001/003 · `MVP_SCOPE.md` ↔ DEC-004 (8 nhóm, luồng lõi, Super Admin tối giản, shared DB + `agency_id`) · `RBAC_AND_I18N.md` ↔ DEC-005/006 (7 vai trò, Client tách loại tài khoản, nhiều vai trò, scope dữ liệu, EN mặc định + VI đầy đủ) · `REPO_INITIALIZATION.md` ↔ DEC-007 · `AUTH_CONTRACT.md` ↔ DEC-008 (email unique toàn hệ thống, token không hạn cứng, Portal có quên mật khẩu, tách scope `app`/`portal`, cross-tenant 404) — đều nhất quán ✅. `git log` xác nhận bootstrap `05aa5b1` đẩy thẳng `main` đúng ngoại lệ DEC-007; các thay đổi sau đi qua PR #1–#4 ✅.
  - Finding minor (không block, đã ghi Inbox): `docs/CONVENTIONS.md:252` còn ghi "chốt stack backend + scope MVP — vẫn đang chờ, chưa bắt đầu code", mâu thuẫn DEC-001/DEC-004 và thực tế đã merge BE-001/BE-002/FE-001. Sửa quy ước thuộc quyền chủ dự án (DEC-002) → QA không tự sửa.
  - Finding minor (không block, đã ghi Inbox): `docs/AUTH_CONTRACT.md` mục 8/DEC-008.3 chốt Portal có quên mật khẩu, nhưng bảng endpoint mục 3 mới có login/logout/me — thiếu `POST /portal/auth/forgot-password` và `/portal/auth/reset-password`. Cần Muse + chủ dự án chốt trước khi chạy test thật QA-002.
  - Observation (không block): `docs/STACK.md` mục 3 vẫn liệt kê multi-tenancy là "chưa quyết" dù DEC-004 đã chốt; README "Getting started" vẫn nói chờ monorepo dù BE-001 đã merge.
  - Không tự merge PR của chính mình (B.6/G.3). Task giữ `IN_REVIEW` chờ Muse approve/merge; Muse hoặc chủ dự án chuyển `DONE` theo ngoại lệ F.2 cho task do OpenCode tự làm. Đề xuất DOC-001 → `DONE` sau khi PR này merge (F.2 cho phép OpenCode nghiệm thu task của Muse).
- Handoff: PR #5 chờ Muse review; sau approve/merge, đề xuất cập nhật DOC-001 → DONE và xử lý 2 mục Inbox ở trên. (Người mở PR không tự merge — G.3.)

---
- Đóng task: DONE 2026-11-21 — do Muse chuyển theo ngoại lệ F.2 (task của chính QA, QA không tự đóng); 2 finding đã xử lý ở PR #9.

## BE-003 — Auth, multi-tenancy & RBAC contract (design)
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: be/BE-003-auth-tenancy-rbac · PR: #8
- Blocked by: BE-002
- Acceptance Criteria: Đề xuất contract Auth (đăng ký/đăng nhập/token) + mô hình multi-tenancy `agency_id` + ma trận phân quyền chi tiết 7 vai trò được Muse soạn và chủ dự án duyệt trước khi phổ biến cho Antigravity/OpenCode (quy trình mục E, Quy ước chung).
- Progress: Hợp đồng đã được chủ dự án DUYỆT ngày 2026-11-20 (kèm 3 chốt tại DEC-008: email unique toàn hệ thống; token không đặt hạn cứng trong MVP; Portal có quên mật khẩu) và công bố tại `docs/AUTH_CONTRACT.md` (PR #4). Phần Backend đã triển khai xong: migrations agencies/roles/super_admins/client_accounts + users.agency_id/locale/is_active; trait BelongsToAgency (global scope theo agency của user đăng nhập, có chống đệ quy khi Sanctum đang nạp tokenable); AuthController + PortalAuthController (token tách ability `app`/`portal`, chặn chéo 403); chuẩn lỗi `{error:{code,message,details}}` + thông điệp EN/VI theo locale; rate limit login 5/phút; link reset mật khẩu trỏ về web app (FRONTEND_URL); seed roles + demo data opt-in (SEED_DEMO_DATA); OpenAPI sinh bằng Scramble tại `packages/contracts/openapi.json` (12 paths). Kiểm chứng tại máy Muse: `php artisan test` **19 passed** (gồm test từng mã lỗi, chặn chéo token, scope cross-tenant), Pint PASS, smoke test HTTP thật: login Owner/Portal đúng payload, token app gọi Portal bị 403 FORBIDDEN, sai mật khẩu với Accept-Language `vi` trả thông điệp tiếng Việt. Chưa kiểm chứng qua Docker (máy Muse không có Docker).
- Handoff: —

---
- Đóng task: DONE 2026-11-21 — QA-002 chạy thật PASS 17/17 API (gồm TC-AUTH-14/15 sau FIX-002); đóng cùng release 0.2.0.

## FE-002 — Internal app login (Auth contract implementation)
- Assignee: Google Antigravity · Level: L2 · Status: DONE
- Branch: fe/FE-002-login · PR: —
- Blocked by: — (hợp đồng `docs/AUTH_CONTRACT.md` đã duyệt — làm bằng mock, không chờ BE-003 code)
- Acceptance Criteria: Màn hình đăng nhập nội bộ gọi `POST /api/v1/auth/login` theo hợp đồng (mock trước, nối API thật khi BE-003 xong); lưu token an toàn phía client; route guard chặn trang nội bộ khi chưa đăng nhập; hiển thị lỗi theo mã lỗi chuẩn (`INVALID_CREDENTIALS`, `AGENCY_LOCKED`, `ACCOUNT_DISABLED`); chuyển EN ↔ VI ngay tại màn login; không hardcode chuỗi hiển thị.
- Progress: —
- Handoff: Bắt đầu được ngay sau khi PR tài liệu BE-003 merge.

---
- Đóng task: DONE 2026-11-21 — luồng login đã được FE-004 nối API thật thay mock; QA E2E PASS; đóng cùng release 0.2.0.

## FE-003 — Client Portal login frame
- Assignee: Google Antigravity · Level: L2 · Status: DONE
- Branch: fe/FE-003-portal-login · PR: —
- Blocked by: — (hợp đồng đã duyệt — làm bằng mock)
- Acceptance Criteria: Khu vực Portal tách riêng tại route `/portal` với layout riêng; màn đăng nhập Portal gọi `POST /api/v1/portal/auth/login` (mock theo hợp đồng); token portal tách biệt token nội bộ (không dùng lẫn); trang tổng quan Portal trống (placeholder theo i18n) sau đăng nhập; EN/VI đầy đủ.
- Progress: Antigravity hoàn thành 2026-11-20: xây dựng khung Client Portal tại route /portal với layout riêng biệt, mock service theo docs/AUTH_CONTRACT.md (login, logout, me, forgot-password, reset-password), token portal_token tách biệt hoàn toàn với app_token, route guard cho Portal, i18n EN/VI đầy đủ (16 vitest tests PASS, tsc PASS, next build PASS). Đang mở PR.
- Handoff: Bắt đầu được ngay sau khi PR tài liệu BE-003 merge.

---
- Đóng task: DONE 2026-11-21 — QA E2E PASS trên bản mock theo hợp đồng Portal; đóng cùng release 0.2.0. (Nối API thật là task riêng sau này.)

## QA-002 — Auth & tenancy test coverage
- Assignee: OpenCode · Level: L1 · Status: DONE
- Branch: qa/QA-002-run-results · PR: #6 (đã merge) + PR kết quả chạy thật này (Muse mở thay OpenCode từ commit d4f3af3 trên branch cũ, vì PR #6 đã đóng)
- Blocked by: BE-003 (đã merge PR #8 — phần API chạy xong); FE-004 (chờ merge để chạy phần E2E)
- Acceptance Criteria: Bộ test case bao phủ: login đúng/sai thông tin, agency bị khoá, tài khoản bị vô hiệu hoá, token portal gọi API nội bộ bị chặn và ngược lại, truy vấn dữ liệu agency khác trả 404, rate limit login; E2E Playwright cho luồng login nội bộ + Portal; kết quả ghi vào task này.
- Progress: OpenCode hoàn thành 2026-11-20 bộ **23 test case** (17 API + 6 E2E) từ `docs/AUTH_CONTRACT.md` đã duyệt (DEC-008), lưu tại `tests/e2e/auth.spec.ts`. Chưa chạy thật vì BE-003/FE-002/FE-003 chưa lên PR — đúng Handoff của task.
  - Phủ Acceptance Criteria: login đúng (TC-AUTH-01, TC-E2E-01), sai email/sai mật khẩu (02, E2E-02), agency khoá (03, E2E-03), tài khoản vô hiệu (04, E2E-03), token Portal → API nội bộ bị chặn (08, E2E-05) và token nội bộ → API Portal bị chặn (09), đọc dữ liệu agency khác → 404 thay vì 403 (11), rate limit 5 lần/phút/IP (13).
  - Phủ thêm theo hợp đồng: token Portal tách biệt + client summary (07), `agency_id` chỉ lấy từ token (10), FK khác agency → 422 `CROSS_TENANT_REFERENCE` (12), logout thu hồi token (14), đổi mật khẩu thu hồi mọi token khác (15), forgot/reset không dò tài khoản + `INVALID_RESET_TOKEN` (16), mã lỗi ổn định nhưng message theo locale (06), E2E Portal `/portal` + guard + EN/VI (E2E-05/06).
  - `test.fixme` có chủ đích: TC-AUTH-17 (Portal forgot/reset) — DEC-008.3 đã chốt nhưng `AUTH_CONTRACT.md` mục 3 chưa định nghĩa endpoint; đã báo tại PR #5 (Inbox QA-001), chờ Muse + chủ dự án chốt. TC-AUTH-11/12 dùng env `E2E_TENANT_RESOURCE_PATH` / `E2E_TENANT_CREATE_PATH` + `test.skip` có lý do tới khi có endpoint nghiệp vụ — không fail giả.
  - Không hardcode secret: mọi tài khoản/ID đọc từ biến `E2E_*` của seed dùng chung (`tests/e2e/README.md`, quy ước H.4). Không thêm dependency hay config chung (L4) — chỉ thêm 1 file spec trong phạm vi sở hữu QA.
  - Kết quả chạy thật (API, 2026-11-20, DB `agency_saas`, seed demo + QA accounts): **14 PASS / 2 FAIL / 2 SKIP** trên tổng 17 ca API. Chi tiết:
    - PASS: TC-AUTH-01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 13, 16, 17 (và TC-AUTH-11/12 SKIP vì chưa có endpoint nghiệp vụ BE-004).
    - FAIL: TC-AUTH-14 và TC-AUTH-15 — sau logout/đổi mật khẩu, token bị xoá trả **500** thay vì 401 `UNAUTHENTICATED` (root cause: `auth:sanctum` middleware gọi `route('login')` không tồn tại trong API-only app). Đã ghi finding Inbox. TC-AUTH-15 fail cùng root cause.
    - SKIP: TC-AUTH-11 (cross-tenant 404), TC-AUTH-12 (cross-tenant FK 422) — chờ BE-004 cung cấp endpoint nghiệp vụ; giữ `test.skip` có lý do, không fail giả.
  - TC-AUTH-17 đã bật (không còn `test.fixme`) sau khi PR #9 bổ sung endpoint Portal forgot/reset; PASS.
  - Môi trường: cần `storage/framework/views` (view cache) cho luồng forgot-password; đã ghi finding setup. Rate limit 5/phút/IP khiến suite phải chạy theo nhóm + flush Redis — ghi nhận trong PR.
  - E2E (TC-E2E-01..06) chưa chạy: FE-004 chưa merge; sẽ chạy sau FE-004.
  - Kết luận: bộ API **PASS có điều kiện** (14/14 ca có thể chạy đều pass; 2 fail cùng 1 bug BE); không tự chuyển `DONE` khi còn fail và còn E2E chưa chạy; không tự merge PR.
- Handoff: Khi BE-003/FE-002/FE-003 mở PR, chạy `tests/e2e/auth.spec.ts` trên DB test riêng của QA (`agency_test`, G.2), bổ sung endpoint Portal forgot/reset sau khi contract chốt, rồi ghi kết quả PASS/FAIL vào task này.

---
- Đóng task: DONE 2026-11-21 — do Muse chuyển theo ngoại lệ F.2 (task của chính QA); kết quả chạy thật PASS 23/23 (API 17/17 + E2E 6/6) theo báo cáo OpenCode 2026-11-21.

## FIX-001 — MinIO image no longer on Docker Hub
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: fix/FIX-001-minio-image · PR: —
- Blocked by: —
- Acceptance Criteria: `docker compose up` kéo được image MinIO (image `minio/minio` đã bị gỡ khỏi Docker Hub — phát hiện khi chủ dự án chạy local lần đầu 2026-11-20); chuyển sang registry chính thức của MinIO tại Quay (`quay.io/minio/minio`); các service còn lại không đổi.
- Progress: Muse sửa 2026-11-20 trong PR này; chờ kiểm chứng bằng lần `docker compose up` đầy đủ tiếp theo tại máy chủ dự án.
- Handoff: —

---

## FE-004 — Nối màn hình đăng nhập nội bộ vào API thật (BE-003)
- Assignee: Google Antigravity · Level: L3 · Status: DONE
- Branch: fe/FE-004-login-real-api · PR: #14
- Blocked by: — (BE-003 đã merge; FE-002 đã merge)
- Acceptance Criteria: thay `mockLogin()` bằng `POST /api/v1/auth/login` thật; lưu token và gọi được `GET /api/v1/auth/me` (user + roles + permissions); các mã lỗi của API (`INVALID_CREDENTIALS`, `AGENCY_LOCKED`, `ACCOUNT_DISABLED`) hiển thị đúng banner đã làm ở FE-002, tôn trọng thông điệp song ngữ API trả về; logout gọi API và xoá token; cách lưu token phải ghi rõ trade-off bảo mật trong PR (ưu tiên httpOnly cookie qua route handler). Cập nhật TASK.md mục này + CHANGELOG.md [Unreleased] Frontend khi làm.
- Progress: Antigravity hoàn thành 2026-11-20: xây dựng BFF route handlers (/api/auth/login, /api/auth/logout, /api/auth/me) với httpOnly cookie app_token; nối POST /v1/auth/login + GET /v1/auth/me; map các mã lỗi chuẩn (INVALID_CREDENTIALS, AGENCY_LOCKED, ACCOUNT_DISABLED) và tôn trọng message song ngữ từ backend; cập nhật AuthContext, LoginForm và test suite (14 tests PASS, tsc PASS, next build PASS). Đang mở PR.
- Handoff: OpenCode review theo ma trận G.3; sau merge, QA-002 chạy thật phần E2E trên luồng này.

---
- Đóng task: DONE 2026-11-21 — QA E2E PASS + chủ dự án nghiệm thu Luồng A ĐẠT 2026-11-21; đóng cùng release 0.2.0.

## BE-004 — Module Client (Nhóm 2) theo hợp đồng CLIENT_CONTRACT
- Assignee: Muse · Level: L3 · Status: IN_REVIEW
- Branch: be/BE-004-client-module · PR: https://github.com/DLoc03/agency-client-management-saas/pull/13
- Blocked by: — (hợp đồng đã duyệt, DEC-009)
- Acceptance Criteria: CRUD Client + Organization + Contacts; tags & bộ lọc phân đoạn; Client Notes nội bộ; cấp/khoá tài khoản Portal cho client (thêm FK `client_accounts.client_id → clients.id`); ma trận quyền clients.* theo hợp đồng; test Pest phủ cách ly tenant + ma trận quyền + luồng tạo tài khoản Portal đăng nhập được; OpenAPI cập nhật; Pint PASS.
- Progress: Hợp đồng duyệt 2026-11-20 (DEC-009, PR #12). Muse đã code xong trong PR này: 6 migrations (clients, organizations, contacts, client_notes, tags + client_tag, FK client_accounts.client_id), ma trận quyền clients.* theo DEC-009 (middleware permission tại API), 17 endpoints (clients CRUD + lọc status/tag/manager/q, contacts, notes, tags, portal-accounts), test: full suite 31 passed (12 test mới cho BE-004), Pint PASS, OpenAPI 21 paths. Kiểm chứng Docker/MySQL thật: nhờ OpenCode/chủ dự án chạy lại migrate trên stack local khi review (máy Muse không có Docker).
- Handoff: OpenCode review theo ma trận G.3; Antigravity làm màn hình quản lý Client (task FE riêng) sau khi hợp đồng chốt, mock-first theo OpenAPI.

---

## FIX-002 — Token bị thu hồi trả 500 thay vì 401 + thiếu thư mục storage khi checkout sạch
- Assignee: Muse · Level: L2 · Status: DONE
- Branch: fix/FIX-002-auth-401-storage · PR: —
- Blocked by: —
- Acceptance Criteria: (1) Request API không gửi `Accept: application/json` (kiểu Playwright) với token đã thu hồi phải trả 401 `UNAUTHENTICATED`, không phải 500 — gốc lỗi: ApplicationBuilder mặc định của Laravel 12 đăng ký guest redirect gọi `route('login')` (route không tồn tại trong app API-only) ngay trong Authenticate middleware; sửa bằng `redirectGuestsTo` trả null + `shouldRenderJsonWhen` cho `api/*`, KHÔNG thêm route login. Có test hồi quy riêng. (2) Checkout sạch phải có `storage/framework/{views,cache,sessions,testing}` + `storage/logs` (thêm `.gitkeep`) để forgot/reset-password không còn 500 "valid cache path". (3) Kèm DEC-010 (chuẩn hoá field reset-password = `password`, sửa AUTH_CONTRACT) và DEC-011 (chuyển vai FE sang OpenCode) theo quyết định của chủ dự án 2026-11-21.
- Progress: Muse sửa xong trong PR này — test hồi quy mới PASS, full suite 32 passed, Pint PASS. Chờ OpenCode review; sau merge, QA chạy lại TC-AUTH-14/15 để xác nhận finding 1 đóng.
- Handoff: OpenCode review theo ma trận G.3 (PR Backend của Muse → OpenCode).

---
- Đóng task: DONE 2026-11-21 — TC-AUTH-14/15 chạy lại PASS; đóng cùng release 0.2.0.

## FIX-003 — MinIO image không còn public (Docker Hub + Quay đều chặn) — đưa MinIO ra khỏi stack mặc định
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: fix/FIX-003-minio-optional · PR: #20
- Blocked by: —
- Acceptance Criteria: `docker compose up -d --build` trên máy sạch chạy được mà không cần kéo image MinIO: service minio chuyển sau profile `storage` (bật thủ công bằng `--profile storage` khi có quyền truy cập image), `api` bỏ `depends_on` vào minio (chưa tính năng nào dùng S3 ở giai đoạn này). Khi module File (Nhóm 7) bắt đầu, chọn lại giải pháp S3 self-host còn được phân phối công khai và ghi quyết định mới.
- Progress: Muse sửa trong PR này sau khi chủ dự án chạy nghiệm thu Mốc 1 bị chặn bởi lỗi 401 từ quay.io (Muse đã tự kiểm chứng: Quay trả 401 ngay cả với token pull ẩn danh — MinIO đã rút toàn bộ image công khai miễn phí). Workaround trước mắt cho máy đang chạy: `docker compose up -d mysql redis mailpit` rồi `docker compose up -d --build --no-deps api web`.
- Handoff: OpenCode review theo ma trận G.3.

---

## FE-005 — Áp dụng hướng thiết kế DEC-013 vào khung ứng dụng nội bộ
- Assignee: OpenCode · Level: L3 · Status: DONE
- Branch: — · PR: —
- Blocked by: PR #19 merge (DEC-013 chính thức có hiệu lực trên main)
- Acceptance Criteria: Khung ứng dụng nội bộ theo mẫu A — Classic Sidebar (DEC-013) với design tokens thống nhất trên shadcn/ui + Tailwind; tuân thủ toàn bộ docs/UI_GUIDELINES.md (responsive nhiều bề rộng, không scroll ngang cho bảng dữ liệu lớn, tương phản chữ, chip/badge một dòng, min-height và empty state giữ khung). Tự kiểm ở ít nhất 3 bề rộng màn hình và báo cáo rõ; Chủ dự án nghiệm thu UI bằng mắt. Mẫu D (Pipeline) cho CRM và hơi hướng C cho Portal áp dụng ở các task màn hình tương ứng sau này, không thuộc task này.
- Progress: Implemented internal app shell (route group (app)/dashboard) with Classic Sidebar, design tokens in globals.css (shadcn-style CSS variables + Tailwind v4 theme), responsive AppShell (desktop sidebar + mobile drawer), Topbar, role chips (single line), stat cards with min-height, empty state. Self-check: tsc --noEmit PASS; pnpm build PASS (en/vi dashboard routes); vitest 24/24 PASS. Responsive classes reviewed for 3 representative widths (mobile 390px drawer, tablet 768px, desktop 1280px) - sidebar collapses to hamburger below md, content grid adapts sm:grid-cols-2 lg:grid-cols-4, no horizontal overflow at shell level. Browser screenshot not available in this environment; verified via build + class review.
- Handoff: OpenCode (vai Frontend, DEC-011); Muse review chéo theo ma trận (OpenCode không tự review code FE của mình).

---

## BE-005 — Module CRM/Lead (Nhóm 1) theo hợp đồng CRM_CONTRACT
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: be/BE-005-crm-lead · PR: —
- Blocked by: PR #19 merge (hợp đồng CRM_CONTRACT + DEC-014 chính thức trên main)
- Acceptance Criteria: Đủ endpoints và quy tắc trong docs/CRM_CONTRACT.md: leads CRUD + lọc, pipeline-summary, convert Lead → Client (tạo Client + Organization + Contact, nối lại contacts, khoá sửa lead, 409 khi convert lại, 422 chống trùng kèm force), lead notes, lead activities + due list, contacts dùng chung (lead_id), ma trận quyền leads.* theo DEC-014, cách ly tenant. Test: bộ test Feature cho module Lead đạt, Pint PASS, OpenAPI cập nhật.
- Progress: Hợp đồng đã được chủ dự án duyệt và công bố trong PR #19 (DEC-014). Muse đã triển khai xong trong PR này: 5 migration, leads CRUD + pipeline-summary + convert, notes, activities + due list, contacts dùng chung; bộ test toàn cục 52 passed, Pint PASS, OpenAPI 32 paths.
- Handoff: OpenCode review theo ma trận G.3.

## FIX-005 — Response tạo mới không phản ánh giá trị mặc định của DB (status/author/is_active trống)
- Assignee: Muse · Level: L1 · Status: IN_REVIEW
- Branch: fix/FIX-005-response-defaults · PR: —
- Blocked by: —
- Acceptance Criteria: Các response POST (tạo client, client note, portal account — và rà soát toàn bộ module BE-003/BE-004) trả về đúng giá trị thực trong DB (status=active, author, locale, is_active) bằng cách nạp lại model/quan hệ trước khi trả resource. Phát hiện khi chủ dự án nghiệm thu Mốc 1 Luồng C: dữ liệu DB đúng, chỉ response hiển thị trống. Kèm test hồi quy cho ít nhất endpoint tạo client.
- Progress: Muse hoàn thành: refresh model sau khi tạo ở ClientController, ClientPortalAccountController, ClientContactController, ClientNoteController; test hồi quy CreateResponseDefaultsTest (4 test) — trước fix fail 3/4, sau fix đạt cả bộ 52 test.
- Handoff: OpenCode review theo ma trận G.3.
## FIX-004 — Web container thiếu INTERNAL_API_URL — mọi login qua BFF đều "fetch failed" / 500
- Assignee: Muse · Level: L2 · Status: IN_REVIEW
- Branch: fix/FIX-004-web-internal-api-url · PR: #21
- Blocked by: —
- Acceptance Criteria: Trong Docker, đăng nhập nội bộ (đúng và sai mật khẩu) trả đúng kết quả của API (200 / 401 kèm mã lỗi) thay vì 500 "fetch failed": thêm `INTERNAL_API_URL: http://api:8000/api` vào environment của service web trong docker-compose.yml. Nguyên nhân: `getBackendApiUrl()` (FE-004) ưu tiên INTERNAL_API_URL nhưng compose chưa hề set biến này, nên BFF rơi về NEXT_PUBLIC_API_URL/localhost — bên trong container web, localhost là chính container web, kết nối bị từ chối trước khi API kịp kiểm tra mật khẩu. Phát hiện khi chủ dự án nghiệm thu Mốc 1 (A1/A2 đều 500 kể cả mật khẩu đúng). Ghi chú review: nhận xét của OpenCode ở PR #14 cho rằng INTERNAL_API_URL "đã set" là chưa chính xác — biến này không tồn tại ở cả compose lẫn code ngoài hàm đọc.
- Progress: Muse sửa trong PR này. PR được merge theo NGOẠI LỆ L5 do chủ dự án duyệt ngày 2026-11-21 (để gỡ chặn nghiệm thu Mốc 1; OpenCode review bù sau merge).
- Handoff: OpenCode review bù theo ma trận G.3.

---

## FIX-006 — Compose hardening: ổ đĩa mặc định local + web chờ api khoẻ (từ review bù FIX-003/FIX-004)
- Status: DONE
- Assignee: Muse · Reviewer: OpenCode
- Mô tả: Hai finding hạ tầng từ đợt review bù của OpenCode: (1) compose mặc định để `FILESYSTEM_DISK: s3` + env AWS trỏ MinIO trong khi MinIO không chạy ở stack mặc định (FIX-003) — bất kỳ luồng ghi file nào trong tương lai sẽ lỗi khó hiểu; đổi mặc định sang `local`, S3 quay lại cùng quyết định storage ở Nhóm 7. (2) `web depends_on: api` chưa có điều kiện sẵn sàng (FIX-004) — thêm healthcheck cho api (đánh `/api/v1/health` bằng php) và để web chờ `condition: service_healthy`.
- Acceptance Criteria: `docker compose up -d --build` chạy như cũ trên máy chủ dự án; web chỉ start sau khi api trả health 200; không đổi hành vi nào khác.
- Progress: 2026-11-21 — Muse triển khai (docker-compose.yml) sau khi chủ dự án merge xong 4 PR #24–#27; chờ OpenCode review.
- Blockers: Không có.

## FIX-007 — Dọn file rác Blade compiled view lọt vào main qua PR #29
- Status: DONE
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: File sinh tự động `apps/api/storage/framework/views/275c7c02e2528e6029079c885e2d2418.php` (Blade view đã biên dịch) bị môi trường của OpenCode commit nhầm vào branch FE-005 và đã vào main khi PR #29 merge. Xoá khỏi repo; thư mục views chỉ giữ `.gitkeep` như thiết kế (FIX-002). File này vô hại khi chạy (Laravel tự biên dịch lại) — đây thuần tuý là vệ sinh repo theo đề xuất của Muse, được chủ dự án duyệt sau merge.
- Acceptance Criteria: File không còn trên main sau khi PR này merge; `storage/framework/views/` chỉ còn `.gitkeep`.
- Progress: 2026-11-21 — Muse đã xoá trên branch `fix/FIX-007-cleanup-compiled-view`; chờ chủ dự án merge.
- Blockers: Không có.

## FIX-008 — Hai finding FE-009 từ QA-005: thiếu key `Shell.nav.team` + label accept-invitation chưa gắn input
- Status: DONE
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: QA-005 ghi nhận 2 lỗi nhỏ không chặn của FE-009: (1) `apps/web/messages/{en,vi}.json` thiếu key `Shell.nav.team` khiến Sidebar log `MISSING_MESSAGE` trên mọi trang Team; (2) form `accept-invitation` dùng `<label>` rời không `htmlFor`/id, phá truy cập theo label (accessibility + E2E `getByLabel`). Muse xử lý theo quy ước thay vai FE (chủ dự án chốt 2026-11-23): bổ sung `Shell.nav.team` (EN "Team" / VI "Nhóm"), gắn `htmlFor` + `id` cho 2 cặp label/input (accept-name, accept-password).
- Acceptance Criteria: Mở trang Team không còn log MISSING_MESSAGE cho `Shell.nav.team`; `getByLabel` truy cập được 2 ô nhập của form accept-invitation; typecheck/build/test đạt; vi.json U+FFFD = 0 và không thêm dấu hiệu mã hoá đôi.
- Progress: 2026-11-24 — Muse đã sửa trên branch `fix/FIX-008-qa005-findings`; chờ chủ dự án nghiệm thu + merge (Muse không tự duyệt FE của chính mình).
- Progress: Đã merge vào main và đóng gói trong bản 0.5.0.
- Blockers: Không có.

## FIX-009 — Lô sửa nghiệm thu tổng hợp vòng 1: crash Invitations + sidebar + điều hướng Team + Select shadcn + seed demo đầy đủ
- Status: DONE
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: Từ buổi nghiệm thu tổng hợp vòng 1 (2026-11-24, chưa đạt, gián đoạn tại mục C3): (1) Trang `/team/invitations` crash "Rendered fewer hooks than expected" vì `useTranslations` bị gọi trong JSX (2 chỗ) — sửa dùng hook đã khai báo ở đầu component; đã rà soát toàn bộ khu vực (app), chỉ file này dính mẫu lỗi này. (2) Sidebar không giữ hết chiều cao khi cuộn trang dài — cấu trúc lại AppShell: khung `h-dvh`, chỉ cột nội dung cuộn, Sidebar cao theo khung. (3) Điều hướng khu vực Team gây hiểu nhầm Member/Team (chủ dự án đối chiếu prompt: prompt FE-009 của Muse thiếu đặc tả điều hướng — lỗi chính ở phía Muse): thêm `team/layout.tsx` với thanh tab chung [Nhóm | Thành viên | Lời mời | Khối lượng công việc] cho mọi trang `/team/*`, mục sidebar "Nhóm" vào trang danh sách team trước (chủ dự án chốt 2026-11-24). (4) Dropdown `<select>` HTML thô tại Projects/Clients/Leads/Team (38 chỗ, 9 file) → component `components/ui/Select.tsx` kiểu shadcn/ui (button + listbox theo design token, hỗ trợ bàn phím và đóng khi bấm ra ngoài). (5) Mở rộng `DemoDataSeeder`: thêm 5 tài khoản theo vai trò (admin/sales/pm/accountant/member@demo.test, mật khẩu "password"), client demo + gắn `client_id` cho tài khoản portal demo, 1 team demo, 2 project demo kèm milestone + task (có task quá hạn để kiểm tra workload) — seeder idempotent. (6) Thêm `docker-compose.acceptance.yml` để chạy web ở bản production khi nghiệm thu (bản dev biên dịch từng route theo từng ngôn ngữ ở lần mở đầu tiên nên có cảm giác lag như chủ dự án phản ánh — không phải lỗi của i18n).
- Acceptance Criteria: Trang Invitations mở bình thường không crash; sidebar phủ hết chiều cao viewport ở trang dài; sidebar "Nhóm" vào danh sách team và có thanh tab chuyển đủ 4 trang con; không còn `<select>` HTML thô trong khu vực (app); seed lại trên DB cũ tạo đủ tài khoản vai trò + 2 project demo mà không trùng lặp; web typecheck/test/build đạt, suite API không hồi quy.
- Progress: 2026-11-24 — Muse đã làm trên branch `fix/FIX-009-acceptance-round1` (theo quy ước thay vai FE, chủ dự án chốt 2026-11-23): web typecheck PASS, test 27/27, build 48 trang PASS; seeder chạy thử bằng test tạm (seed 2 lần: 6 user đúng vai trò, portal có client_id, 2 project, 5 task, team 3 thành viên), suite API 86/86 PASS (4 test auth báo lỗi khi thiếu APP_KEY trong worktree mới — lỗi môi trường, đã xác nhận đạt khi có APP_KEY); chờ chủ dự án nghiệm thu + merge (Muse không tự duyệt FE của chính mình).
- Blockers: Không có.

## FE-013 — Nối Client Portal vào API thật (thay bản mock của FE-003)
- Status: DONE
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: Nghiệm thu vòng 2 mục D4 phát hiện tài khoản portal tạo ở Clients không đăng nhập được ở cổng Portal — nguyên nhân: Portal vẫn là bản mock của FE-003 (đăng nhập đối chiếu tài khoản cứng trong `lib/portal-auth/mock.ts`, token giữ ở sessionStorage + cookie JS), chưa từng nối API thật. Task này nối Portal vào API thật đã có sẵn từ BE-003 (portal auth) và BE-006 (portal projects read-only): (1) BFF routes `/api/portal/auth/login|logout|me|forgot-password|reset-password` — token Sanctum lưu trong httpOnly cookie `portal_token` đúng mẫu FE-004 của app nội bộ, tách biệt hoàn toàn với `app_token`; proxy portal riêng `lib/bff/portal-proxy.ts` (kèm xử lý status không body 204/205/304). (2) `portal-auth` viết lại: context gọi BFF (bootstrap phiên bằng `/me`), session chỉ giữ danh tính client + agency, xoá hẳn `mock.ts`, `storage.ts` và bộ test mock (web test 27 → 17 vì 10 test mock bị xoá theo). (3) Trang chủ Portal thay khối placeholder bằng danh sách dự án thật của chính khách hàng đó (trạng thái, % tiến độ, số task xong/tổng, hạn) và thêm trang chi tiết `/portal/projects/[id]` chỉ-đọc (mô tả, mốc thời gian, cột mốc, công việc) — dữ liệu từ PortalProjectResource, không lộ ngân sách/hồ sơ nội bộ. Điều hướng: đăng nhập → `/portal` (danh sách) → bấm thẻ dự án → chi tiết → link quay lại danh sách. Thêm namespace i18n `Portal.projects` EN/VI và gỡ 2 key placeholder `dashboard.mockNotice`/`emptyNotice`; màu chip trạng thái dùng chung bản đồ `lib/status-colors.ts` của FIX-010 (nội dung giống hệt, chờ hợp nhất khi cả hai PR vào main).
- Acceptance Criteria: Tài khoản portal tạo ở Clients (kể cả tài khoản seed `client@demo.test`) đăng nhập được ở Portal cả EN lẫn VI; đăng nhập sai báo đúng mã lỗi; quên/đặt lại mật khẩu chạy qua API thật (mail ở Mailpit); danh sách + chi tiết dự án khớp dữ liệu của client đó (client khác không thấy); token không xuất hiện trong JS storage; typecheck/test/build đạt; file tiếng Việt sạch 2 lớp kiểm tra byte.
- Progress: 2026-11-24 — Muse đã làm trên branch `fe/FE-013-portal-real-api` (theo quy ước thay vai FE, chủ dự án chốt thứ tự 2026-11-24): web typecheck PASS, test 17/17 (sau khi xoá 10 test mock), build 54 trang PASS; chờ chủ dự án nghiệm thu + merge (Muse không tự duyệt FE của chính mình). Nên merge PR #51 (FIX-010) trước; nếu TASK.md/CHANGELOG.md xung đột khi merge PR này thì chỉ là xung đột sổ sách, Muse sẽ phát hành lại PR sạch.
- Blockers: Không có.
## FIX-010 — Lô sửa nghiệm thu tổng hợp vòng 2: lỗi 204 ở BFF proxy + picker thành viên + validation form Mời + polish UI theo feedback chủ dự án
- Status: DONE
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: Từ buổi nghiệm thu vòng 2 (2026-11-24; R1/R2/R4/R5, B2/B4/B5, D1–D3, E2–E4 đạt; R5 xác nhận bản production nhanh và ổn định hơn hẳn bản dev — cảm giác "lag đa ngôn ngữ" là do dev mode biên dịch theo route/locale, không phải lỗi i18n): (1) Tab thứ 4 của khu vực Team hiện key thô `Teams.workload` vì key đó là nhóm key con — tab chuyển sang dùng `workload.title`. (2) Thu hồi lời mời (và mọi thao tác API trả 204) báo lỗi "Invalid response status code 204": BFF proxy gắn body vào Response có status 204 — sửa proxy trả body rỗng đúng chuẩn cho 204/205/304, hết toàn cục cho mọi endpoint DELETE trả 204. (3) Badge loại trong Dòng thời gian của project hiện chuỗi thô "task"/"milestone" — bổ sung key `Projects.timelineTypes` EN/VI và hiển thị nhãn đã dịch. (4) Gốc rễ B3/C1/C2 — các ô nhập userID/số còn sót: lọc task theo người được gán, người được gán trong form task, thêm thành viên vào project, người phụ trách khi tạo project, trưởng nhóm khi tạo/sửa team — tất cả chuyển thành dropdown chọn từ danh sách thành viên (Select của FIX-009). Chỉ còn 2 ô số hợp lệ: ngân sách và ID khách hàng dự phòng khi chưa có khách hàng nào. (5) Form Mời thành viên: thiếu vai trò/email nay báo lỗi ngay trong form thay vì banner ngoài trang (key `Teams.invitationsForm.validation`). (6) Polish theo feedback: chip trạng thái có màu ngữ nghĩa dùng chung (`lib/status-colors.ts`: Active xanh lá, Đang xử lý xanh dương, Đủ điều kiện tím, Chờ xám, Tạm dừng vàng, Quá hạn/ huỷ đỏ) áp cho Clients/Projects/Leads; card Client bấm cả card để vào chi tiết (nút Xoá không bị ảnh hưởng); thẻ Kanban có cursor grab/grabbing khi kéo được; hàng Workload thêm avatar chữ cái + ô số liệu riêng, quá hạn tô đỏ; nút chính có icon (user-plus/plus qua bộ Icon), nút Quay lại dạng text kèm icon chevron, nút × gỡ thành viên có vùng bấm tròn lớn hơn; cursor pointer cho mọi phần tử bấm được (globals.css — Tailwind v4 mặc định bỏ pointer ở button); dấu * cho trường bắt buộc ở các form chính (một số form Clients/Leads đã có sẵn từ FE-010/FE-011, nay đồng bộ thêm Projects/Team/Mời + placeholder của form liên hệ/tài khoản portal).
- Acceptance Criteria: Tab Workload hiện đúng nhãn; thu hồi lời mời và các thao tác xoá trả 204 không còn báo lỗi; không còn ô nhập userID ở các luồng thành viên (trừ 2 ngoại lệ đã ghi); badge timeline hiển thị "Công việc/Cột mốc"; các polish ở mục (6) hiện diện trên các màn hình đã liệt kê; typecheck/test/build đạt; file tiếng Việt sạch 2 lớp kiểm tra byte.
- Progress: 2026-11-24 — Muse đã làm trên branch `fix/FIX-010-round2-findings` (theo quy ước thay vai FE, chủ dự án chốt 2026-11-23): web typecheck PASS, test 27/27, build 48 trang PASS; chờ chủ dự án nghiệm thu + merge (Muse không tự duyệt FE của chính mình).
- Blockers: Không có. (Riêng D4 vòng 2 — tài khoản portal tạo ở Clients không đăng nhập được ở cổng Portal — nguyên nhân là cổng Portal vẫn là bản mock của FE-003, chưa từng nối API thật; xử lý ở task riêng FE-013 nối Portal vào API thật, chờ chủ dự án chốt thứ tự.)

## FIX-011 — Đăng xuất Portal kẹt ở trang trắng (nghiệm thu vòng 3, mục P6)
- Status: DONE
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: Vòng 3 đạt mọi mục trừ P6: bấm Đăng xuất ở Portal thì phiên đăng xuất nhưng không về được trang đăng nhập, phải tải lại trang. Nguyên nhân: `logout()` của portal (từ thời mock) gọi BFF xoá cookie kiểu "bắn rồi quên" rồi chuyển trang ngay; middleware thấy cookie `portal_token` vẫn còn nên đá `/portal/login` ngược về `/portal`, trong khi trang chủ Portal lúc đó không còn phiên nên render trắng và hiệu ứng chuyển trang không chạy lại. App nội bộ không dính vì logout của FE-004 vốn là async. Sửa: `logout()` của portal chuyển thành async — chờ BFF xoá cookie xong mới `setSession(null)`, nút Đăng xuất ở trang chủ Portal `await logout()` rồi mới chuyển trang.
- Acceptance Criteria: Bấm Đăng xuất ở Portal về thẳng trang đăng nhập, không cần tải lại; các mục vòng 3 còn lại không hồi quy; typecheck/test/build đạt.

## FE-012 — Branding Brewbase: tên site, logo + biến thể màu, nút hiện mật khẩu, avatar mặc định
- Status: DONE
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: Lô branding để dành sau nghiệm thu (chủ dự án nhắc lại 2026-11-24): (1) Tên site: tiêu đề trang (tab trình duyệt) "Brewbase - Agency & Client Management" / "Brewbase - Quản lý Agency & Khách hàng" qua metadata theo locale (key `Shell.siteTitle`), brand ở sidebar và Portal đổi thành "Brewbase", favicon là logo. (2) Logo nền tảng mới: ký hiệu chữ B hình học trên nền ô bo góc (`components/shell/Logo.tsx` + file SVG ở `apps/web/public/`), 4 biến thể màu theo bề mặt: violet (chính, dùng ở sidebar app nội bộ), emerald (Portal), dark, light. (3) Nút Eye/EyeClosed hiện/ẩn mật khẩu: component dùng chung `components/ui/PasswordInput.tsx` (kèm nhãn i18n `Common.showPassword`/`hidePassword`), gắn ở cả 5 ô mật khẩu: đăng nhập nội bộ, đăng nhập Portal, đặt lại mật khẩu Portal, chấp nhận lời mời, tạo tài khoản portal ở Clients. (4) Avatar mặc định cho người dùng: component `components/ui/Avatar.tsx` — chữ cái đầu của TỪ CUỐI trong họ tên (tên gọi theo thứ tự tên Việt) trên nền tròn, màu chọn xác định theo id người dùng (8 màu, cùng một người luôn cùng màu) để nhận diện nhanh cạnh các tên hiển thị nhỏ; gắn ở khối người dùng dưới sidebar, thẻ thành viên ở Danh bạ, hàng Workload (thay vòng tròn cũ) và chip thành viên trong chi tiết dự án. Màu primary của UI: Chủ dự án chốt tím thương hiệu #7B61FF (2026-11-24) — token `--primary`/`--ring` ở globals.css đổi sang HSL 250 100% 69% cho cả light và dark, chữ trên nền primary là trắng; Portal giữ emerald theo DEC-013.
- Acceptance Criteria: Tab trình duyệt hiện đúng tiêu đề Brewbase theo ngôn ngữ; sidebar/Portal hiện logo mới đúng biến thể; cả 5 ô mật khẩu có nút con mắt bấm đổi qua lại được; avatar hiển thị đúng chữ cái tên cuối + màu ổn định theo từng người ở 4 vị trí đã gắn; typecheck/test/build đạt; file tiếng Việt sạch 2 lớp kiểm tra byte.
- Progress: 2026-11-24 — Muse đã làm cả FIX-011 + FE-012 trên branch `fix/FIX-011-logout-branding` (theo quy ước thay vai FE): web typecheck PASS, test 17/17, build 54 trang PASS; chờ chủ dự án nghiệm thu + merge (Muse không tự duyệt FE của chính mình).
- Blockers: Không có.

## FIX-012 — Polish UI theo feedback nghiệm thu của chủ dự án (2026-11-25)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Ba chỉnh sửa từ feedback của chủ dự án khi nghiệm thu tại công ty: (1) PasswordInput — nút Eye/EyeClosed phải nằm TRONG ô input: nguyên nhân nút nằm ngoài là input thiếu `w-full` (wrapper `relative` rộng hết cột, input co theo nội dung nên nút absolute ở mép phải của wrapper rơi ra ngoài khung input); sửa ở component dùng chung — wrapper `w-full`, input luôn `w-full pr-10` — áp cho cả 5 ô mật khẩu. (2) Màu primary dùng cho CHỮ hơi sáng khó đọc: thêm token `--primary-text` (250 84% 60% ở light, 250 100% 76% ở dark) và class `text-primary-text` cho các chữ/link màu primary; màu primary cho nền/nút giữ nguyên #7B61FF. (3) Sidebar: đổi nền từ nâu đen ấm (240 5.9% 10%) sang tím than lạnh (250 24% 11%, accent/border/muted cùng tông tím) cho hợp tông logo violet và không lệch tông với dashboard nhiều màu về sau; logo trên sidebar đổi sang biến thể `light` (màu logo gốc giữ nguyên ở mọi nơi khác).
- Acceptance Criteria: Chủ dự án mở app kiểm tra bằng mắt: icon Eye nằm trong khung input ở trang đăng nhập; chữ màu primary đậm dễ đọc hơn; sidebar tông tím than + logo biến thể light hài hoà. Typecheck + build PASS.
- Blockers: Không có.
## BE-008 — Module Finance & Billing (Nhóm 5) theo hợp đồng FINANCE_CONTRACT
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: OpenCode
- Mô tả: Triển khai module Finance & Billing theo `docs/FINANCE_CONTRACT.md` (DEC-019, chủ dự án duyệt theo đề xuất 2026-11-25): invoices + invoice_items + payments (BelongsToAgency), số hoá đơn tự sinh INV-{YYYY}-{4 số} theo agency cấp lúc tạo và bất biến, tổng tiền lưu sẵn, trạng thái draft/sent/paid/cancelled + Overdue suy ra lúc đọc, thanh toán thủ công nhiều lần (không trả thừa), PDF qua barryvdh/laravel-dompdf, endpoint sửa thông tin chuyển khoản/VietQR của agency, Portal chỉ đọc invoice của client mình, ProjectResource thêm invoiced_total/collected_total tính lúc đọc. Ma trận quyền invoices.*/payments.* theo hợp đồng (Accountant toàn quyền Finance; Sales/PM chỉ xem; delete chỉ Owner + chỉ Draft).
- Acceptance Criteria: Toàn bộ tiêu chí mục 7 của FINANCE_CONTRACT; test PHPUnit cho CRUD + tiền/thuế + trạng thái + thanh toán + PDF + Portal scope + cách ly tenant; Pint PASS; xác minh migration trên MySQL 8 (bài học PR #57).
- Progress (2026-11-26): Triển khai xong trên branch be/BE-008-finance, chờ OpenCode review: migrations invoices + invoice_items + payments + 4 cột payment details ở agencies; models Invoice/InvoiceItem/Payment (BelongsToAgency); số hoá đơn INV-{YYYY}-{seq} đếm cả bản ghi đã xoá mềm nên không tái dùng số; tổng tiền lưu sẵn, Overdue suy ra lúc đọc kèm stored_status và bộ lọc ?status=overdue; thanh toán thủ công (PAYMENT_NOT_ALLOWED / OVERPAYMENT_NOT_ALLOWED, trả đủ tự chuyển Paid + paid_at, xoá thanh toán tính lại trạng thái); PDF qua dompdf có watermark DRAFT/CANCELLED; PATCH /agencies/{id}/payment-details (Owner/Admin, agency khác trả 404); Portal chỉ đọc invoice của client mình; ProjectResource thêm invoiced_total / collected_total / remaining_budget; RBAC invoices.* / payments.* / agencies.payment-details.update theo ma trận hợp đồng; mã lỗi mới INVOICE_EMPTY, INVOICE_NOT_EDITABLE, CANNOT_CANCEL_INVOICE, CANNOT_DELETE_INVOICE, PAYMENT_NOT_ALLOWED, OVERPAYMENT_NOT_ALLOWED (en + vi). Kiểm chứng: 30 test mới trong tests/Feature/Finance, toàn suite 159 PASS trên cả SQLite và MySQL 8, migrate:fresh --seed sạch trên MySQL 8, Pint PASS.
- Ghi chú: Task FE/QA cho Nhóm 5 chỉ soạn SAU khi BE-008 merge (kỷ luật prompt — không soạn prompt phụ thuộc trước).

## FE-016 — Landing page theo mẫu Editorial (chủ dự án duyệt mẫu 4, 2026-11-25)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Thay trang gốc tạm thời ("Giai đoạn nền tảng") bằng landing page theo mẫu 4 "Editorial" do chủ dự án chọn trong 6 mẫu Muse sinh (3 mẫu đầu bị chê hơi trẻ con; hướng chốt: chững chạc kiểu SaaS B2B, không emoji/hiệu ứng, tím chỉ làm điểm nhấn, có mô phỏng giao diện app thật). Gồm: header (logo + chuyển ngữ EN/VI + nút Đăng nhập), khối giới thiệu + 3 số liệu (8 nhóm nghiệp vụ, song ngữ, đa agency), nút Đăng nhập vào `/login` và liên kết Cổng khách hàng vào `/portal/login` (trước đây phải gõ tay URL), mô phỏng sản phẩm bằng CSS thuần (sidebar tím than + card dự án), footer. Toàn bộ chuỗi qua i18n namespace Home (EN + VI đầy đủ).
- Acceptance Criteria: Chủ dự án mở trang gốc ở cả 2 ngôn ngữ kiểm tra bằng mắt; nút Đăng nhập/Portal chuyển đúng trang. Typecheck + build PASS.
- Blockers: Không có.

## FIX-015 — Thiếu khóa i18n `actions.detail` khiến menu hiện mã khóa (chủ dự án báo 2026-11-25)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: FIX-014 đổi nhãn action mở xem thành Chi tiết/Detail và code tham chiếu `t("actions.detail")` ở 3 nơi (danh sách dự án, danh sách nhóm, danh sách thành viên) nhưng khóa `detail` chưa từng được thêm vào `Projects.actions` và `Teams.actions` — next-intl hiển thị nguyên mã khóa trong menu. Lỗi ở khâu triển khai FIX-014 của Muse (báo cáo PR lúc đó ghi đã thêm khóa nhưng thực tế không có). Sửa: thêm `detail` = "Detail" / "Chi tiết" vào cả 2 namespace, EN + VI; đã quét lại toàn bộ khóa `actions.*` mà 3 file trên tham chiếu — tất cả đều phân giải được.
- Acceptance Criteria: Chủ dự án mở menu ⋮ ở danh sách dự án/nhóm/thành viên, mục đầu tiên hiện "Chi tiết" (VI) / "Detail" (EN) kèm icon mắt, không còn mã khóa. Typecheck + build PASS.
- Blockers: Không có.

## FE-018 — UI đăng nhập Portal theo mẫu P2 Bento kính mờ (chủ dự án duyệt 2026-11-25)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Trang `/portal/login` làm lại theo mẫu P2 "Bento kính mờ" do chủ dự án chọn trong 3 mẫu Muse sinh (P1 Card Emerald, P2 Bento kính mờ, P3 Chia đôi): nền panel gradient xanh ngọc, card đăng nhập kính mờ (logo emerald + tiêu đề chào mừng), 3 ô bento dưới card giới thiệu Dự án/Công việc/Hoá đơn, liên kết quay về đăng nhập nội bộ cho nhân viên agency. Header/footer của portal layout giữ nguyên (áp dụng cho mọi trang Portal). Form đăng nhập Portal giữ nguyên logic và palette emerald sẵn có. Thêm 9 khóa i18n vào `Portal.login` EN + VI.
- Acceptance Criteria: Chủ dự án mở `/portal/login` ở 2 ngôn ngữ kiểm tra bằng mắt; đăng nhập bằng tài khoản client demo vẫn vào Portal như cũ; link Đăng nhập nội bộ hoạt động. Typecheck + build PASS.
- Blockers: Không có.

## FIX-014 — Feedback UI vòng 2 của chủ dự án (2026-11-25)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Bốn chỉnh sửa từ ảnh nghiệm thu của chủ dự án sau FIX-013: (1) Trang chi tiết dự án: nút "Về danh sách" đứng một hàng riêng ở trên, tên dự án + tên khách + trạng thái xuống dưới nút (trước đây nằm cùng hàng). (2) Tiêu đề card công việc: màu primary vẫn hơi sáng — đổi sang màu chữ chính (foreground, gần đen) cho dễ đọc. (3) Menu three-dot thêm icon cho từng mục (mắt = Chi tiết, bút chì = Sửa thật, thùng rác = Xoá, check = Đánh dấu xong, xoay ngược = Mở lại); các nút "Sửa" trên card danh sách thực chất là vào xem chi tiết nên đổi tên thành "Chi tiết/Detail" (khoá i18n mới `actions.detail` ở namespace Projects + Teams) — mục Sửa mở form thật (cột mốc, người liên hệ) giữ nguyên nhãn Sửa. (4) Trang vào app đầu tiên (landing): Chủ dự án yêu cầu Muse sinh vài mẫu thiết kế để duyệt chọn trước, mẫu được chọn mới triển khai kèm nút chuyển sang trang đăng nhập — phần này làm riêng sau khi chủ dự án chọn mẫu.
- Acceptance Criteria: Chủ dự án mở app kiểm tra bằng mắt các điểm trên. Typecheck + build PASS.
- Blockers: Không có.

## FE-017 — UI trang đăng nhập theo mẫu L2 Card trung tâm (chủ dự án duyệt 2026-11-25)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Trang `/login` làm lại theo mẫu L2 "Card trung tâm" do chủ dự án chọn trong 3 mẫu Muse sinh (L1 Chia đôi Editorial, L2 Card trung tâm, L3 Panel tối): header mảnh (liên kết Về trang chủ + chuyển ngữ EN/VI), một card giữa trang (logo Brewbase ở trên, tiêu đề, form), cuối card có lối sang Cổng khách hàng; footer tối giản. Đồng thời `LoginForm` chuyển từ palette indigo/neutral cũ (từ FE-002, chưa từng qua design token) sang design token hiện hành (primary/border-input/muted) cho đồng bộ app — chỉ đổi class trình bày, không đổi logic/validate/luồng đăng nhập. Thêm 4 khóa i18n vào `Auth.login` (heading, backHome, portalPrompt, portalLink) EN + VI. Trang đăng nhập Portal giữ nguyên bản sắc emerald riêng.
- Acceptance Criteria: Chủ dự án mở `/login` ở 2 ngôn ngữ kiểm tra bằng mắt; đăng nhập bằng tài khoản demo vẫn vào thẳng dashboard; link Quên mật khẩu, chuyển ngữ, Về trang chủ và lối sang Portal hoạt động. Typecheck + build PASS.
- Blockers: Không có.

## BE-011 — Client Portal & Collaboration (Nhóm 7) theo hợp đồng PORTAL_CONTRACT
- Status: DONE
- Assignee: Muse (BE) · Reviewer: OpenCode (QA) + chủ dự án
- Mô tả: Triển khai Nhóm 7 theo `docs/PORTAL_CONTRACT.md` (DEC-028, chủ dự án duyệt cả 12 điểm Q1–Q12 theo đề xuất 2026-11-27): cột `client_visible` cho milestones/tasks (mặc định hiện, sửa qua PATCH sẵn có) và Portal chỉ tính tiến độ trên phần hiển thị; project draft/cancelled ẩn khỏi Portal; bảng `project_files` hai chiều trên disk private (giới hạn 20 MB + allowlist đuôi trong config/portal.php, tải qua endpoint stream có xác thực); bảng `portal_comments` — một luồng trao đổi duy nhất theo project, tách hẳn task_comments nội bộ; bảng `approval_requests` (pending/approved/changes_requested, comment bắt buộc khi yêu cầu sửa, phản hồi một lần và bất biến, account bất kỳ của cùng client record đều phản hồi được, ghi responded_by); `GET /portal/dashboard` tổng hợp một lần gọi; history tổng hợp lúc đọc từ comment + approval + sự kiện invoice công khai (không bảng activity); Notifier thêm `portal.comment` (→ quản lý dự án + thành viên dự án) và `portal.approval_response` (→ người tạo request + quản lý dự án), in-app only, MVP không email cho client; 2 khóa quyền mới `portal.files.manage` + `portal.approvals.manage` (Owner/Admin/PM), trả lời luồng trao đổi chỉ cần `projects.view`.
- Acceptance Criteria: Toàn bộ tiêu chí mục 8 của PORTAL_CONTRACT; test PHPUnit trong `tests/Feature/Portal/` (lọc hiển thị + mẫu số tiến độ, draft/cancelled 404, ghim client trên mọi endpoint mới kể cả download/respond, giới hạn upload, vòng đời approval + thông báo đúng người nhận, dashboard, thứ tự history trộn 3 nguồn); toàn suite PASS trên SQLite và MySQL 8; Pint PASS.
- Progress: 2026-11-27 — Muse triển khai trên branch `be/BE-011-portal-collaboration` từ `origin/main` (`bb2d63d`).
- Progress: 2026-11-27 — Vòng sửa theo QA-008 (F0–F5): Pint sạch toàn bộ file PHP thay đổi (F0); kiểm tra đuôi file upload theo file thật thay vì tên client gửi (F1, kèm test bằng UploadedFile thật); bổ sung comment lý do bypass ở StoreApprovalRequest (F2); phản hồi approval thành thao tác nguyên tử có điều kiện `status = pending` (F3); dashboard loại invoice thuộc project draft/cancelled khỏi tổng nợ (F4); bổ sung comment lý do bypass trong PortalCollaborationTest (F5). Suite 213 PASS trên SQLite, Pint PASS.
- Blockers: Không có.

## QA-008 — Rà soát BE-011 Nhóm 7 (Portal & Collaboration)
- Status: DONE
- Assignee: OpenCode (QA) · Reviewer: Muse + chủ dự án
- Mô tả: Review chéo BE-011 theo mục 8 của `docs/PORTAL_CONTRACT.md`: lọc hiển thị và mẫu số tiến độ phía Portal, ẩn project draft/cancelled, ghim client_id trên mọi endpoint Portal mới (file/comment/approval/history/dashboard), giới hạn upload + mime/size theo file thật, vòng đời approval (bất biến sau phản hồi, APPROVAL_ALREADY_RESPONDED, comment bắt buộc khi changes_requested), người nhận hai thông báo mới, suite chạy trên MySQL 8.
- Blocked by: BE-011 (chỉ bắt đầu sau khi PR BE-011 mở).
- Acceptance Criteria: Báo cáo PASS/FAIL theo từng mục của hợp đồng kèm bằng chứng chạy test; không tự sửa code BE trong task này.
- Blockers: Chờ BE-011.

## FE-023 — Portal & Collaboration UI (Nhóm 7): Portal + section Client Portal nội bộ
- Status: DONE
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: FE cho Nhóm 7 theo `docs/PORTAL_CONTRACT.md` mục 7: Portal (dashboard thêm khối Cần bạn duyệt + invoice chưa thanh toán + File mới; chi tiết project thêm Files / Trao đổi / Duyệt bàn giao / Lịch sử; giữ phong cách Bento emerald DEC-013) và phía nội bộ (section "Client Portal" trong chi tiết project: công tắc client_visible, quản lý Files, Approvals, luồng Trao đổi, Lịch sử; chuông thông báo render thêm `portal.comment` / `portal.approval_response`). Ghi chú hướng UI của chủ dự án (DEC-028): Portal là bề mặt phía khách — khách ít thao tác và thao tác đơn giản, chất lượng trình bày quan trọng hơn mật độ thông tin; FE-023 bắt đầu bằng các trang mẫu thiết kế để chủ dự án duyệt trước khi triển khai, như quy trình mẫu của các đợt UI trước.
- Blocked by: QA-008 (chỉ soạn prompt sau khi BE-011 merge và QA-008 PASS — kỷ luật prompt).
- Acceptance Criteria: Chốt khi soạn prompt sau QA-008; tuân thủ DEC-013 (Portal Bento emerald), DEC-021/023/025 và quy ước i18n EN + VI đầy đủ.
- Blockers: Không có (BE-011 + QA-008 đã qua).
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fe/FE-023-portal-collaboration-ui` từ `origin/main` (`bfdc0f3`). Hướng thiết kế theo mẫu chủ dự án duyệt: bố cục A (Bento kính mờ) + diện mạo C (tiến độ nổi bật) cho Portal; nội bộ giữ phong cách workspace.
- Progress: 2026-11-27 — Vòng sửa R1–R3: lịch sử địa phương hoá (Portal.historyTypes + Projects.portal.historyTypes), lỗi file/bình luận/phê duyệt hiển thị tại chỗ (DEC-025), bỏ { default } khỏi t(); thêm khoá historyDecisionApproved/Changes.

## FIX-031 — Batch BE nhỏ tồn đọng Nhóm 5: GET payment-details + validate project cùng client (mục 4 trong thứ tự chủ dự án duyệt 2026-11-27)
- Status: DONE
- Assignee: Muse (BE) · Reviewer: OpenCode (QA) + chủ dự án
- Mô tả: (a) Thêm `GET /agencies/{id}/payment-details` — cùng quyền `agencies.payment-details.update` (Owner/Admin) và cùng response shape với PATCH, để form cài đặt prefill dữ liệu đã lưu thay vì mở trống (hạn chế đã ghi trong PR #89; không thêm khóa quyền mới). (b) Validate `invoice.project_id` phải thuộc cùng client với `invoice.client_id` trên cả create và update — khi update chỉ đổi client hoặc chỉ đổi project thì cặp (client, project) sau cập nhật vẫn được kiểm; project của client khác cùng workspace → 422 `PROJECT_CLIENT_MISMATCH`, project của workspace khác vẫn 422 `CROSS_TENANT_REFERENCE`; mã lỗi mới có trong `lang/en|vi/api.php`; `docs/FINANCE_CONTRACT.md` §4.3 + §5 bổ sung quy tắc theo mẫu amendment `INVOICE_NOT_EDITABLE` (PR #80).
- Acceptance Criteria: GET trả đúng 4 trường đã lưu (agency chưa lưu gì trả null), Sales Manager 403, agency khác 404; create/update với project của client khác → 422 `PROJECT_CLIENT_MISMATCH` (kể cả update chỉ đổi client), cùng client và không có project → OK, project cross-agency vẫn `CROSS_TENANT_REFERENCE`; toàn suite PHPUnit PASS trên SQLite + test Finance PASS trên MySQL 8; Pint PASS.
- Progress: 2026-11-27 — Muse triển khai trên branch `fix/FIX-031-group5-leftovers` từ `origin/main` (`c7b2157`, merge PR #96).
- Blockers: Không có.

## BE-009 — Workflow & Notifications (Nhóm 6) theo hợp đồng WORKFLOW_CONTRACT
- Status: DONE
- Assignee: Muse (BE) · Reviewer: OpenCode (QA) + chủ dự án
- Mô tả: Triển khai Nhóm 6 theo `docs/WORKFLOW_CONTRACT.md` (DEC-026, chủ dự án duyệt nguyên văn theo đề xuất 2026-11-27): bảng `notifications` tự xây (BelongsToAgency, `dedupe_key` duy nhất chống nhắc trùng) + cột `created_by` bổ sung cho `tasks`/`invoices`; service `App\Support\Notifier` là điểm tạo thông báo duy nhất (chỉ tạo cho membership staff đang hoạt động trong agency của token, không bao giờ báo cho chính người thực hiện hành động, lỗi thông báo không làm hỏng hành động nghiệp vụ); API đọc/đánh dấu đã đọc (list + `unread` filter, unread-count, read, read-all — ghim theo danh tính + agency của token, id lạ trả 404, không thêm khóa quyền mới); sự kiện `task.assigned` / `task.status_changed` / `task.commented` / `invoice.status_changed` gắn tại controller task/comment/invoice và tại `Invoice::refreshStatusFromPayments()` cho các chuyển trạng thái do thanh toán (gồm cả Paid quay về Sent khi xoá thanh toán); email chỉ cho `task.assigned` + invoice sang Paid qua job `SendNotificationMail` (payload mang agency_id, chạy trong Tenant::run, render theo locale lưu trên tài khoản, mẫu `NotificationMail` + `lang/en|vi/mail.php`); lệnh `reminders:run` chạy lịch 01:00 UTC, đánh giá theo múi giờ từng agency — task/milestone sắp hạn + quá hạn, lead quá 3 ngày chưa liên hệ, invoice quá hạn chỉ nhắc nội bộ (Accountant + Owner, không bao giờ gửi khách) — kèm xoá thông báo quá 90 ngày.
- Acceptance Criteria: Toàn bộ tiêu chí mục 8 của WORKFLOW_CONTRACT; test PHPUnit trong `tests/Feature/Workflow/` cho từng trigger sự kiện (kèm loại trừ actor + membership đã vô hiệu), cách ly chéo user/agency của API thông báo, từng rule reminders + dedupe chạy 2 lần trong ngày + ca biên múi giờ agency + dọn dẹp 90 ngày; toàn suite PASS trên SQLite và MySQL 8; Pint PASS.
- Progress: 2026-11-27 — Muse triển khai trên branch `be/BE-009-workflow-notifications` từ `origin/main` (`3001fd6`, release 0.7.0).
- Blockers: Không có.

## FE-021 — Chuông thông báo + trang thông báo (Nhóm 6)
- Status: DONE
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: FE cho Nhóm 6 theo `docs/WORKFLOW_CONTRACT.md` mục 9: icon chuông kèm badge số chưa đọc ở khung app, panel dropdown (khoảng 10 thông báo mới nhất, nút đánh dấu tất cả đã đọc), trang `/notifications` đầy đủ dùng lại component Pagination dùng chung, liên kết sâu từ thông báo tới task/invoice/dự án tương ứng; toàn bộ chuỗi hiển thị qua namespace i18n `Notifications.*` (EN + VI) render từ `type` + `data` của API.
- Blocked by: BE-009 — chỉ soạn prompt chi tiết sau khi BE-009 merge (kỷ luật prompt, đúng nhịp FE-020 của Nhóm 5).
- Acceptance Criteria: Chốt khi soạn prompt sau BE-009; tuân thủ DEC-021/023/024/025 và quy ước skeleton/phân trang hiện hành.
- Blockers: Không có (BE-009 đã merge).
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fe/FE-021-notifications-ui` từ `origin/main` (`c7b2157`).

## FIX-035 — Gọn lại giao diện mục Tài khoản Portal ở chi tiết khách hàng (phát hiện khi nghiệm thu, 2026-11-27)
- Status: DONE
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: Mục Tài khoản Portal ở trang chi tiết khách hàng (phía Workspace) dàn hàng ngang quá sơ sài. Sắp xếp lại mỗi hàng tài khoản thành 3 vùng (khối danh tính hai dòng tên/email + Avatar; chip trạng thái + dòng meta đăng nhập gần nhất text-xs; hành động), cỡ chữ nhỏ lại một nấc (nội dung text-sm, meta text-xs), và nút Vô hiệu hóa thành nút danger-soft nổi bật (nền đỏ nhạt + viền đỏ + chữ đỏ đậm + icon khoá) theo quy tắc chung mới của chủ dự án cho nút nguy hiểm — đồng thời ghi quy tắc vào docs/UI_GUIDELINES.md mục 7. Chỉ trình bày: không đổi API/logic/i18n keys.
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fix/FIX-035-portal-accounts-ui` từ `origin/main` (`bb2d63d`); Muse bổ sung khi review: icon `lock` còn thiếu trong bộ Icon dùng chung và hồ sơ TASK/CHANGELOG chưa được push kèm.
- Acceptance Criteria: `npx -y pnpm@10.0.0 exec tsc --noEmit` PASS; `npx -y pnpm@10.0.0 build` PASS; `npx -y pnpm@10.0.0 vitest run` PASS (22/22); i18n 725 = 725; byte-check OK; nhìn bằng mắt: hàng tài khoản gọn hai dòng, nút Vô hiệu hóa nổi bật có icon khoá và vẫn mở đúng hộp thoại xác nhận, form cấp tài khoản hoạt động, 375px không vỡ layout.
- Blockers: Không có.

## FE-022 — Nút chuyển ngôn ngữ bằng cờ quốc gia ở Topbar (Nhóm 6/7, 2026-11-27)
- Status: DONE
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: Thêm nút cờ tròn (VN/UK) cạnh chuông thông báo ở Topbar khu vực staff; bấm chuyển locale giữ nguyên trang; tái sử dụng logic `router.replace(pathname, { locale })` của `LocaleSwitcher`; vẽ cờ bằng SVG inline (`FlagIcon`), không emoji/ảnh ngoài. Thêm key `Common.switchLanguage`.
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fe/FE-022-language-toggle` từ `origin/main` (`27484cd`).
- Acceptance Criteria: `npx -y pnpm@10.0.0 exec tsc --noEmit` PASS; `npx -y pnpm@10.0.0 build` PASS; `npx -y pnpm@10.0.0 vitest run` PASS (22/22); i18n parity 725 = 725; byte-check OK.
- Blockers: Không có.

## FIX-033 — Phạm vi thao tác trên task: chỉ assignee / quản lý dự án / vai trò quản lý (phát hiện khi nghiệm thu FE-021, 2026-11-27)
- Status: DONE
- Assignee: Muse (BE) + OpenCode (FE) · Reviewer: Chủ dự án
- Mô tả: Theo DEC-027 (chủ dự án chốt theo đề xuất của Muse tại nghiệm thu FE-021): API trước nay chỉ chặn thao tác trên task theo quyền vai trò, thiếu kiểm tra phạm vi — staff không được giao vẫn sửa/comment/checklist được task của người khác (mâu thuẫn DEC-005), FE lại render đủ nút thao tác rồi để user ăn banner 403 thô (trái DEC-025). Phần BE: quy tắc một điểm tại Task::canBeActedOnBy() (assignee, hoặc quản lý dự án qua projects.project_manager_id, hoặc membership hiện tại là Owner / giữ vai trò Admin / Project Manager); guard áp cho PATCH + DELETE task, tạo comment, tạo/sửa/xoá checklist — vi phạm trả 403 TASK_ACTION_FORBIDDEN (lang EN/VI); TaskResource thêm cờ can_act tính theo cùng quy tắc. Phần FE (làm sau, chờ PR BE merge): khoá các control theo can_act kèm ghi chú tại chỗ trên trang chi tiết task, bỏ banner 403 thô.
- Acceptance Criteria: Test PHPUnit mới tests/Feature/Projects/TaskActionScopeTest.php — assignee thao tác được (đổi trạng thái, comment, thêm + tick checklist); Team Member không được giao (vẫn xem được task qua tư cách thành viên dự án) bị 403 TASK_ACTION_FORBIDDEN ở PATCH task / POST comment / POST + PATCH + DELETE checklist; quản lý dự án (chỉ giữ vai trò Team Member) thao tác được; vai trò Project Manager / Admin / Owner thao tác được mọi task; payload GET task có can_act đúng (true cho assignee + Owner, false cho thành viên không được giao). Toàn suite PASS; Pint PASS; byte-check OK.
- Progress: 2026-11-27 — Muse triển khai phần BE trên branch `fix/FIX-033-task-action-scope` từ `origin/main` (`472d0e7`). Phần FE ⏸ chờ PR BE này merge mới soạn prompt (kỷ luật prompt).
- Progress: 2026-11-27 — OpenCode triển khai phần FE trên branch `fe/FIX-033-task-detail-gating` từ `origin/main` (`e705717`): khoá control theo `can_act`, ghi chú tại chỗ, bỏ banner 403 thô, deep-link thông báo task → chi tiết task, description có vùng nền.
- Blockers: Không có ở phần BE; phần FE chờ PR BE merge.
## FIX-032 — Nhãn trường Thuế và hàng nhãn mục hoá đơn (phát hiện khi nghiệm thu FE-020, 2026-11-27)
- Status: DONE
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: (1) Đổi giá trị VI của `Finance.fields.taxRate` từ "Thuế (%)" thành "Thuế" để tránh nhân đôi "(%)" với component. (2) Thêm hàng nhãn (Mô tả/Số lượng/Đơn giá) trên lưới mục trong `InvoiceForm`, nhãn nhỏ riêng trên mobile (`sm:sr-only`), đổi placeholder Số lượng/Đơn giá thành tên trường.
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fix/FIX-032-invoice-form-labels` từ `origin/main` (`472d0e7`).
- Acceptance Criteria: `npx -y pnpm@10.0.0 exec tsc --noEmit` PASS; `npx -y pnpm@10.0.0 build` PASS; `npx -y pnpm@10.0.0 vitest run` PASS (22/22); i18n 723 = 723; byte-check OK.
## FIX-034 — Thanh cuộn dọc thừa ở tab Team + khung viền nút chuông thông báo (phát hiện khi nghiệm thu FE-021, 2026-11-27)
- Status: DONE
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: (1) Thêm `overflow-y-hidden` vào nav tab Team (giữ `overflow-x-auto`) để loại bỏ thanh cuộn dọc thừa; quét pattern tương tự → không có chỗ khác. (2) Bỏ khung viền/nền hộp của nút chuông ở Topbar, giữ icon, badge, vùng bấm và hover nền mờ.
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fix/FIX-034-team-tab-scrollbar` từ `origin/main` (`472d0e7`).
- Acceptance Criteria: `npx -y pnpm@10.0.0 exec tsc --noEmit` PASS; `npx -y pnpm@10.0.0 build` PASS; `npx -y pnpm@10.0.0 vitest run` PASS (22/22); i18n 723 = 723; byte-check OK; nhìn bằng mắt trang Team không còn cuộn dọc, chuông không khung viền.
- Blockers: Không có.

## FIX-030 — Icon mũi tên cho nút Previous/Next của phân trang (phát hiện khi nghiệm thu FIX-029, 2026-11-27)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: Thay chữ Previous/Next trên component dùng chung `Pagination` bằng icon `chevron-left` (Next dùng `chevron-left` xoay 180° vì Icon chưa có `chevron-right`); thêm `aria-label` từ `Common.prev`/`Common.next`, giữ kích thước nút `h-9 min-w-9` và logic disabled/click/dropdown/số trang không đổi.
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fix/FIX-030-pagination-icons` từ `origin/main` (`e5c5e71`).
- Acceptance Criteria: `npx -y pnpm@10.0.0 exec tsc --noEmit` PASS; `npx -y pnpm@10.0.0 build` PASS; `npx -y pnpm@10.0.0 vitest run` PASS (22/22); i18n EN = VI 707 = 707; byte-check OK; nhìn bằng mắt ở Invoices/Projects hai nút mũi tên đều kích thước với nút số trang, disabled đúng ở trang đầu/cuối.
- Blockers: Không có.

## FIX-029 — Mobile hoá danh sách/chi tiết hoá đơn, chống tràn ngang, phân trang hiện đại (phát hiện khi nghiệm thu FE-020, 2026-11-27)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: (1) Danh sách Invoices render trùng bảng + card ở mobile: bọc bảng trong `hidden lg:block`, card mobile đổi sang `lg:hidden`, thống nhất breakpoint `lg` như Projects/Clients; bộ lọc xếp dọc full-width ở mobile. (2) Sửa tràn ngang ở 375px cho card danh sách Projects và Invoices (truncate/min-w-0/break-words, bỏ chiều rộng cứng vượt viewport), desktop không đổi. (3) Trang chi tiết hoá đơn: chip trạng thái `self-start` để không kéo full chiều ngang, bảng Payments và Line items có bản card mobile theo DEC-021, thêm nút Back về `/invoices` ở đầu trang. (4) Component dùng chung `Pagination` (số trang + Previous/Next + chọn 10/20/30/50/100 dòng/trang, reset trang 1 khi đổi filter/số dòng), áp dụng cho Invoices và Projects; thêm khoá i18n `Common.pagination.*` EN/VI. (5) Bỏ ký tự "+" text trùng icon Plus ở nút Add item trong `InvoiceForm`, quét các nút khác trong phạm vi Invoices.
- Progress: 2026-11-27 — OpenCode triển khai trên branch `fix/FIX-029-mobile-pagination` từ `origin/main` (`ad3c6e7`).
- Acceptance Criteria: `npx -y pnpm@10.0.0 exec tsc --noEmit` PASS; `npx -y pnpm@10.0.0 build` PASS; `npx -y pnpm@10.0.0 vitest run` PASS (22/22); i18n EN = VI khớp tuyệt đối, không khóa lơ lửng; byte-check OK; kiểm tra bằng mắt ở 375px: Invoices chỉ còn card, Projects/Invoices không tràn ngang, chip chi tiết không tràn, Payments dạng card, nút Back hoạt động.
- Blockers: Không có.

## FIX-028 — Layout hoá đơn: i18n validation, header danh sách, chi tiết hoá đơn (phát hiện khi nghiệm thu FE-020, 2026-11-26)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án
- Mô tả: (1) Loại bỏ chuỗi tiếng Việt hardcode trong `InvoiceForm.validate()` và các fallback trong phạm vi invoices/finance, thêm nhóm khoá `Finance.validation.*` + `Finance.hints.*` + `Finance.errors.pdfFailed` (EN/VI). (2) Gom hai nút hành động trang danh sách hoá đơn vào một container bên phải, tiêu đề bên trái, nhãn một dòng. (3) Làm lại trang chi tiết: header chỉ số hoá đơn + chip, lưới thông tin 2/4 cột, notes dưới lưới, footer bảng colSpan đúng cột Amount, header bảng 11px, hàng nút hành động ngay dưới lưới với nhãn một dòng và thứ tự Send/Download PDF/Cancel/Delete.
- Progress: 2026-11-26 — OpenCode triển khai trên branch `fix/FIX-028-invoice-layout` từ `origin/main`.
- Acceptance Criteria: `npx -y pnpm@10.0.0 exec tsc --noEmit` PASS; `npx -y pnpm@10.0.0 build` PASS; `npx -y pnpm@10.0.0 vitest run` PASS (22/22); i18n EN = VI khớp tuyệt đối, không khóa lơ lửng; byte-check OK; không còn chuỗi tiếng Việt hardcode trong phạm vi việc 1.
- Blockers: Không có.

## FIX-027 — Vòng lặp render vô hạn ở trang danh sách hoá đơn (phát hiện khi nghiệm thu FE-020, 2026-11-26)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse (thay vai FE theo quy ước) · Reviewer: Chủ dự án (nghiệm thu bằng mắt)
- Mô tả: Trang `/invoices` (FE-020) cho `useEffect` nạp dữ liệu phụ thuộc vào chính state `loading` mà `load()` thay đổi (deps `[session, firstLoad, loading, load]`), nên mỗi lần nạp xong lại kích hoạt nạp tiếp — trang render/fetch liên tục, dropdown filter nhảy focus và giật lag; chỉ xảy ra ở Invoices vì các trang danh sách khác dùng mẫu FE-019. Sửa theo đúng mẫu Clients/Projects: bỏ state `firstLoad`/`showSkeleton` tự chế, dùng `hasLoaded` + hook dùng chung `useDelayedSkeleton(loading && !hasLoaded)` (DEC-021 §9), effect nạp dữ liệu chỉ còn deps `[session, load]`. Không đổi giao diện, không đổi API.
- Progress: 2026-11-26 — Muse sửa trên branch `fix/FIX-027-invoice-list-loop` từ main `2a5c97c`; chờ build/test và PR, chủ dự án merge rồi nghiệm thu lại mục A.
- Acceptance Criteria: Mở `/invoices` không còn render/fetch lặp (Network chỉ gọi 1 lần khi đổi filter/trang), dropdown filter thao tác mượt, skeleton chỉ hiện ở lần tải đầu; `build` + `vitest` PASS.
- Blockers: Không có.

## FIX-026 — Thay hộp confirm mặc định bằng dialog dùng chung kiểu shadcn/ui (chủ dự án yêu cầu sau nghiệm thu FIX-023, 2026-11-26)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: OpenCode (FE) · Reviewer: Muse + chủ dự án (nghiệm thu bằng mắt)
- Mô tả: Thay toàn bộ 11 điểm xác nhận native trong app nội bộ bằng component/hook dùng chung `ConfirmDialog` / `useConfirm` (không thêm dependency, không dùng Radix): 7 điểm `confirm()` đã liệt kê (Projects list + detail với milestone/task, Teams list + detail, Thu hồi lời mời) và 4 điểm `window.confirm()` phát hiện thêm khi quét (Clients list + detail, Leads detail — xoá khách/lead/contact). Dialog tự dựng theo mẫu `ActionMenu` (DEC-024): portal ra `document.body`, overlay mờ, panel giữa màn hình, Escape/click ngoài = Huỷ, nút xác nhận phá huỷ màu đỏ, mặc định focus nút Huỷ, con trỏ pointer, không animation khi người dùng giảm chuyển động. Provider đặt tại `apps/web/src/app/[locale]/(app)/layout.tsx`. Nhãn nút lấy từ `Common.actions.{cancel,delete,revoke}` (EN + VI; namespace `Common` trước đây chưa có `actions` nên thêm 3 khóa mỗi ngôn ngữ), câu hỏi vẫn dùng nguyên khóa i18n cũ của từng màn. Không đụng BE, không đụng Portal, không đổi handler hay kết quả nghiệp vụ — chỉ đổi cơ chế xác nhận.
- Progress: 2026-11-26 — OpenCode triển khai xong trên branch `fix/FIX-026-confirm-dialog` (từ `origin/main` e832108): component/hook `ConfirmDialog` + provider ở layout app, 11 call site chuyển sang `confirmAction(...)`, bổ sung `Common.actions` EN/VI. Kiểm chứng: `npx -y pnpm@10.0.0 build` PASS (dùng `distDir` tạm vì thư mục `.next` cũ thuộc root, đã khôi phục cấu hình), `npx -y pnpm@10.0.0 vitest run` 22/22 PASS, `typecheck` PASS, i18n 572 khóa EN = VI không lơ lửng, byte-check OK, grep không còn native confirm. Chờ Muse + chủ dự án nghiệm thu; KHÔNG mở PR.
- Acceptance Criteria: Mười một call site trên dùng dialog mới, xác nhận thì giữ nguyên thao tác xoá/thu hồi, Huỷ/Escape/click ngoài thì không thay đổi dữ liệu; `grep -rn "confirm(" apps/web/src` không còn lời gọi native; Chủ dự án + Muse nghiệm thu bằng mắt ít nhất một ca xoá và ca thu hồi lời mời ở EN/VI; `npx -y pnpm@10.0.0 build` + `npx -y pnpm@10.0.0 vitest run` PASS; khóa i18n EN = VI, không khóa lơ lửng, byte-check `TASK.md`/`CHANGELOG.md` không tăng dấu mã hoá đôi và không có U+FFFD.
- Blockers: Không có.

## FIX-025 — Bản địa hoá cảnh báo theo mã lỗi ở modal Mời thành viên (chủ dự án phát hiện tại nghiệm thu FIX-023, 2026-11-26)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Tại nghiệm thu FIX-023, vị trí cảnh báo trong modal Mời đã đúng (nằm trong modal) nhưng nội dung vẫn là message thô tiếng Anh của API (API trả theo locale lưu trên tài khoản, lệch ngôn ngữ giao diện — cùng gốc rễ DEC-025 đã xử lý cho trạng thái 403). Modal Mời nay ánh xạ các mã lỗi nghiệp vụ sang khóa i18n `Teams.errors.*` (EN + VI, câu chữ khớp lang của BE): `INVITATION_PENDING` (mời trùng email đang chờ), `ALREADY_MEMBER` (email đã là thành viên); nút Gửi lại cũng ánh xạ `INVITATION_ALREADY_ACCEPTED`. Mã lạ vẫn fall back về message API như cũ.
- Acceptance Criteria: Chủ dự án mở Team → Lời mời ở giao diện VI: mời trùng email đang chờ → cảnh báo tiếng Việt ngay trong modal; mời email đã là thành viên → cảnh báo tiếng Việt tương ứng; web build PASS; khóa i18n EN = VI, không khóa lơ lửng (kiểm cả khóa động `errors.${code}`).

## FE-020 — Finance & Billing UI (Group 5)
- Assignee: OpenCode · Reviewer: Muse + chủ dự án (Muse+chủ dự án) · Level: L3 · Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Branch: fe/FE-020-finance-ui · PR: —
- Blocked by: —
- Acceptance Criteria: Sidebar có mục Invoices; danh sách hiển thị hoá đơn mẫu, filter Overdue chỉ ra hoá đơn quá hạn, bấm dòng vào chi tiết. Tạo hoá đơn: dropdown dự án chỉ hiện dự án của khách hàng đã chọn, số INV-2026-… tự sinh, sửa Draft tính lại tổng. Gửi Draft không có item cảnh báo tại nút; ghi payment vượt số dư cảnh báo ngay trong form; ghi đủ tiền → Paid. Member mở /invoices thấy Forbidden ngôn ngữ hiện tại; Sales xem + tải PDF, không thấy nút Gửi/Xoá. Portal (client@demo.test) xem hoá đơn + thông tin chuyển khoản, không tạo payment. Trang /finance/payment-details chỉ Owner/Admin. Đối soát ngân sách ở chi tiết dự án. next build PASS, vitest run PASS, i18n EN=VI, không có `confirm(` native mới.
- Progress: OpenCode bắt đầu 2026-11-26: tạo nhánh fe/FE-020-finance-ui từ main, khám phá cấu trúc web, bắt đầu triển khai.
- Handoff: —

## FIX-024 — (Tạm hoãn) Token giới hạn cho người được mời có danh tính nhưng chưa có membership nào
- Status: DONE — chủ dự án chốt 2026-11-26: ghi nhận là giới hạn đã biết, hoãn triển khai, chỉ mở lại khi chủ dự án yêu cầu (đã mở lại theo Đợt 1 được chủ dự án duyệt 2026-11-28)
- Assignee: Muse (BE) · Reviewer: OpenCode (QA) + chủ dự án
- Progress: 2026-11-28 — BE xong theo hướng đã thống nhất 2026-11-26 (DEC-030): login có 0 membership nhưng có lời mời đang chờ (khớp user_id hoặc email, đúng loại bề mặt staff/portal, chưa chấp nhận/thu hồi/hết hạn) trả payload `invitation_only` + token ability `invitation` (60 phút, không gắn membership/agency) kèm tóm tắt lời mời; token bị xoá ngay khi accept thành công; không có lời mời thì vẫn 403 `NO_ACTIVE_MEMBERSHIP` như cũ. Test mới `InvitationLoginTest` (7 test) phủ: cấp token + shape token, accept bằng token đó rồi login bình thường, token bị xoá sau accept, không lời mời thì từ chối, lời mời hết hạn/thu hồi/đã nhận thì từ chối, lệch loại (client vs staff), token bị chặn ở endpoint nghiệp vụ và select-agency, accept lời mời của người khác thì 403 INVITATION_IDENTITY_MISMATCH. Chờ QA (OpenCode) rà soát; phần FE xử lý cờ `invitation_only` làm tiếp sau khi BE merge.
- Mô tả: Giới hạn của luồng chấp nhận lời mời (BE-010/DEC-020): người được mời đã có danh tính nhưng đang có 0 membership đang hoạt động (ví dụ khách bị xoá khỏi hệ thống khiến membership bị vô hiệu hoá, sau đó được mời làm nhân viên) rơi vào vòng lặp chết — accept trả 403 `INVITATION_LOGIN_REQUIRED` nhưng đăng nhập lại bị từ chối `NO_ACTIVE_MEMBERSHIP` vì chưa có membership nào, không còn đường hoàn tất. Hướng fix đã thống nhất: khi đăng nhập có 0 membership nhưng tồn tại lời mời đang chờ cho email đó, BE cấp token giới hạn chỉ dùng cho việc xem/xác nhận lời mời (không gắn membership, không vào được app — ResolveTenant chặn), FE đi tiếp `returnTo` về trang accept như bình thường.
- Acceptance Criteria: Chưa áp dụng (task hoãn). Khi mở lại: identity có 0 membership + lời mời đang chờ đăng nhập được tại trang accept và xác nhận thành công; token giới hạn gọi mọi endpoint nghiệp vụ đều bị chặn; bộ test BE xanh trên cả SQLite và MySQL.

## FIX-023 — Phản hồi tại vị trí tương tác + trạng thái không có quyền (chủ dự án yêu cầu tại nghiệm thu FE-015, 2026-11-26; DEC-025)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Bốn điểm. (1) Hai trang accept (nội bộ + Portal) tự chuyển hướng sang trang accept đúng loại lời mời khi mở nhầm bề mặt, giữ nguyên token. (2) Ưu tiên tuyệt đối trạng thái sai tài khoản ở trang accept: đang đăng nhập bằng danh tính khác thì chỉ hiện cảnh báo, không hiện form đặt mật khẩu/nút nhận lời mời (lỗi nghiệm thu mục B4 — trước đây form email mới và khối cảnh báo hiện đồng thời). (3) Quét toàn app theo DEC-025: lỗi của form/section hiển thị ngay trong form/section đó — chi tiết khách hàng (gồm form cấp quyền Portal), chi tiết lead (gồm khối chuyển đổi), chi tiết dự án (gồm các modal thêm thành viên/cột mốc/task và section gán team), chi tiết task (checklist, bình luận), chi tiết thành viên (hồ sơ, vai trò) và nhóm, các form tạo ở trang danh sách (khách hàng gồm cả form thẻ, lead, dự án) và các modal (mời thành viên, tạo nhóm); banner đầu trang chỉ còn cho lỗi tải trang và hành động cấp trang. (4) Trang không có quyền (API 403 `FORBIDDEN`) hiển thị trạng thái bản địa hoá theo ngôn ngữ giao diện (component `Forbidden` dùng chung, khóa `Common.forbidden`) ở mọi trang danh sách/chi tiết; bản địa hoá các chuỗi hardcode còn sót (confirm xoá ở Projects, ghi chú giới hạn Admin ở chi tiết thành viên). `lib/projects/api` từ nay đính kèm code/status vào lỗi như các lib khác.
- Acceptance Criteria: Chủ dự án nghiệm thu ở production: cấp quyền Portal trùng email → cảnh báo đỏ hiện ngay trong section Portal; đăng nhập bằng member@demo.test mở Khách hàng/Dự án → trang "không có quyền truy cập" đúng ngôn ngữ đang chọn (EN/VI); mở link mời khách ở trang accept nội bộ → tự sang trang accept Portal; mở link mời email mới khi đang đăng nhập tài khoản khác → chỉ thấy cảnh báo sai tài khoản, không thấy form/nút nhận lời mời; web build PASS, vitest PASS, không khóa i18n lơ lửng.

## FIX-022 — Chú thích semantics gỡ team trong chi tiết dự án (chủ dự án yêu cầu tại nghiệm thu FIX-021, 2026-11-26)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Tại nghiệm thu FIX-021, chủ dự án xác nhận hành vi gỡ team hiện tại là đúng thiết kế TEAM_CONTRACT §4 (chỉ gỡ thành viên vào qua team và chưa có task; thành viên có task được giữ thành thành viên trực tiếp; thành viên thêm riêng không bị ảnh hưởng) nhưng yêu cầu thêm một chú thích nhỏ để người dùng không hiểu lầm. Bổ sung đúng một dòng chú thích tĩnh (khóa i18n `Projects.teamAssignment.note`, EN + VI) ngay dưới hàng nút Gán/Gỡ trong section gán team của trang chi tiết dự án. Không đổi hành vi, không đổi API.
- Acceptance Criteria: Chủ dự án mở chi tiết dự án ở production: dòng chú thích hiển thị đúng nội dung EN/VI dưới hàng nút Gán/Gỡ; web build PASS; không khóa i18n lơ lửng.

## FIX-021 — Hiển thị team đã gán trong chi tiết dự án (góp ý chủ dự án 2026-11-26, chủ dự án duyệt phương án A qua trang mẫu)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Trước đây trang chi tiết dự án không hiển thị bền vững team nào đã được gán: section gán team chỉ có ô chọn + nút Gán/Gỡ + dòng kết quả tạm, chip thành viên không ghi nguồn team, tải lại trang là mất dấu vết. Chủ dự án duyệt phương án A từ trang mẫu "Preview 3 phương án hiển thị team đã gán": (1) BE bổ sung trường via_team_id vào danh sách thành viên ở ProjectMemberController (endpoint mà trang chi tiết đang dùng) và vào ProjectResource cho nhất quán bề mặt API — dữ liệu gốc đã có sẵn ở pivot project_members. (2) FE: section Gán team thêm hàng "Team đã gán" dạng chip (tên team + số thành viên team đóng góp, suy ra từ via_team_id của các thành viên hiện tại — đúng ngữ nghĩa snapshot: team chỉ còn được tính là đã gán khi còn ít nhất một thành viên trong dự án), trạng thái rỗng hiện "Chưa gán team nào"; chip của thành viên đến từ team có thêm nhãn nhỏ tên team; team đã bị xoá thì nhãn hiện "Team đã xoá". Danh sách team nay tải cho mọi người xem (không chỉ người có quyền sửa dự án) để phân giải tên team cho nhãn, lỗi tải thì nhãn tự ẩn. Thêm 4 khóa i18n Projects.teamAssignment (EN + VI).
- Acceptance Criteria: Chủ dự án mở chi tiết dự án "Website Redesign for Demo Client" ở production, gán Demo Delivery Team rồi tải lại trang: hàng "Team đã gán" còn nguyên chip team kèm số thành viên, các thành viên đến từ team có nhãn tên team trên chip; gỡ team thì hàng chip biến mất tương ứng. API: suite 129 test PASS, Pint PASS; web build PASS.

## FIX-020 — Menu kebab bị khung bảng cắt + thống nhất click dòng/card (feedback chủ dự án tại nghiệm thu FIX-019, 2026-11-26)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Hai phần. PHẦN 1 (đã làm, PR riêng): thống nhất điều hướng theo DEC-023 — chủ dự án chốt Cách 1 "click dòng/card vào chi tiết" cho toàn bộ table row và card data: bảng Tasks trong chi tiết dự án thêm click dòng (tiêu đề chuyển thành chữ thường), card task mobile click toàn card; card mobile của Projects/Members và card Teams thêm click toàn card; Workload thêm click dòng/card vào chi tiết thành viên; bỏ mục "Chi tiết" khỏi kebab ở Projects/Members/Teams (kebab chỉ còn hành động thật), riêng bảng Members hết hành động trên dòng nên bỏ hẳn cột kebab và phân bổ lại bề rộng cột; Kanban CRM là ngoại lệ có chủ đích (card kéo–thả đổi giai đoạn). PHẦN 2 (đã làm, gộp cùng PR): menu kebab bị khung bảng cắt ở các dòng cuối (DataTable framed bọc overflow-hidden, menu absolute mở xuống bị cắt — bằng chứng là ảnh của chủ dự án tại trang Projects; bảng không khung không bị). Chủ dự án chốt hướng (c) kèm nguyên tắc dùng shadcn/ui linh động theo từng component (DEC-024): ActionMenu render menu qua portal với position fixed bám theo vị trí nút bấm, tự lật lên trên khi sát đáy viewport và giữ vị trí khi cuộn trang — menu không còn bị bất kỳ khung chứa nào cắt.
- Acceptance Criteria: Phần 1 — chủ dự án chạy production, bấm thử từng danh sách (Clients, Projects, Members, Teams, Workload, Tasks trong chi tiết dự án) ở cả desktop và bề rộng mobile: click dòng/card đều vào đúng trang chi tiết, kebab chỉ còn hành động. Phần 2 — mở menu ở dòng cuối của bảng có khung (trang Projects) và thử cuộn trang khi menu đang mở: menu hiển thị trọn vẹn, không bị cắt. Typecheck + build PASS.

## FIX-019 — Tinh chỉnh hiển thị dữ liệu sau nghiệm thu FE-019 (DEC-022, chủ dự án duyệt mẫu 2026-11-26)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Áp dụng DEC-022 từ feedback nghiệm thu FE-019 của chủ dự án (kèm ảnh chụp trang chi tiết dự án): (1) header table giảm còn 11px + khóa một dòng + ellipsis (component DataTable dùng chung, mọi bảng hưởng lợi); (2) Priority hiển thị dạng chip màu ngữ nghĩa ở bảng Tasks trong chi tiết dự án, card mobile của task và trường priority ở chi tiết task (helper mới `priorityBadgeClass`: urgent đỏ, high đỏ hồng, medium hổ phách, low xám); (3) bỏ viền lồng nhau ở trang chi tiết dự án theo nguyên tắc "một khối dữ liệu = một cấp viền": DataTable thêm prop `framed` — bảng Tasks nằm trong section thì bỏ khung riêng, chỉ giữ kẻ dòng, ô ở mép áp sát padding của section; milestone và card task mobile bỏ viền từng item, phân tách bằng divider; (4) skeleton lần tải đầu của trang chi tiết dự án làm lại đúng hình học: section Tasks dùng skeleton dạng table đúng 6 cột và tuân thủ quy tắc hiện sau ~200ms như các trang danh sách (trước đây là thanh xám chung chung và hiện ngay lập tức). Ngoài phạm vi: checkbox chọn nhiều dòng cho thao tác hàng loạt — chủ dự án chủ động hoãn 2026-11-26, chỉ làm khi chủ dự án chỉ định màn hình cụ thể.
- Acceptance Criteria: Chủ dự án chạy app ở chế độ production (WEB_MODE=prod) kiểm tra bằng mắt trang chi tiết dự án: header bảng Tasks một dòng, không phình; Priority là chip màu; section Milestones/Tasks chỉ còn một cấp viền; mở trang chi tiết với mạng chậm (hoặc throttle trong DevTools) thấy skeleton dạng bảng. Typecheck + build PASS.
- Blockers: Không có.

## FIX-017 — Portal login: gradient chưa phủ hết chiều cao trang (chủ dự án báo 2026-11-26)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Sau FIX-016, gradient đã phủ kín chiều ngang nhưng còn một dải nền xám dưới chân trang trên màn hình cao: `h-full` trên thẻ main không giãn hết vùng nội dung. Sửa cơ chế giãn chiều cao: wrapper nội dung của Portal layout chuyển thành flex column, main của trang đăng nhập dùng `flex-1` để gradient phủ kín toàn bộ chiều cao giữa header và footer. Các trang Portal khác không đổi giao diện (main của chúng giữ chiều cao theo nội dung như trước).
- Acceptance Criteria: Chủ dự án mở `/portal/login` trên màn hình cao: gradient phủ kín từ dưới header tới sát footer, không còn dải xám; các trang Portal khác (danh sách dự án, chi tiết) hiển thị như cũ. Typecheck + build PASS.
- Blockers: Không có.

## FIX-016 — Mất 4 khóa Auth.login khi merge PR #63 + Portal login fill nền toàn trang (chủ dự án báo 2026-11-26)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: Hai việc. (1) Trang đăng nhập nội bộ hiện mã khóa `Auth.login.heading/backHome/portalPrompt/portalLink`: 4 khóa FE-017 thêm vào đã bị mất khỏi main khi squash merge PR #63 (cùng cơ chế mất mục tài liệu đã xử lý ở PR #66 — đợt khôi phục đó chỉ rà TASK.md/CHANGELOG.md, chưa rà file messages sau merge #63; đây là thiếu sót rà soát của Muse). Khôi phục nguyên văn 4 khóa EN + VI. Muse đã chạy rà soát toàn app: 642 tham chiếu khóa i18n, chỉ đúng 4 khóa này bị treo, mọi khóa khác (Home của FE-016, Portal.login của FE-018, actions.detail của FIX-014) đều nguyên vẹn. Từ nay sau MỖI lần merge PR đụng file messages, Muse chạy lại rà soát khóa treo trước khi báo cáo. (2) Theo feedback của chủ dự án: nền gradient của trang đăng nhập Portal trước đây chỉ là một panel bo góc nổi giữa trang — nay gradient fill toàn bộ vùng trang từ mép này sang mép kia (bỏ khung panel), header/footer Portal giữ nguyên.
- Acceptance Criteria: Chủ dự án mở `/login`: tiêu đề "Đăng nhập Brewbase", link "← Về trang chủ", dòng "Bạn là khách hàng? Vào Cổng khách hàng →" hiển thị đúng chữ ở cả EN/VI, không còn mã khóa. Mở `/portal/login`: gradient phủ kín toàn trang, không còn panel nổi. Typecheck + build PASS; rà soát khóa treo = 0.
- Blockers: Không có.

## FIX-013 — Menu three-dot cho card dữ liệu + sửa tràn ngang mobile (feedback chủ dự án 2026-11-25)
- Status: DONE
- Assignee: Muse (thay vai FE theo quy ước 2026-11-23) · Reviewer: Chủ dự án (nghiệm thu bằng mắt + merge)
- Mô tả: (1) Quy ước mới của chủ dự án: mọi hành động trên card dữ liệu (Sửa/Xoá/Đánh dấu xong...) thu gọn vào một nút icon three-dot (component dùng chung mới `ActionMenu` + icon `more-vertical`, đóng khi bấm ra ngoài/Esc), bấm mới hiện danh sách hành động — không hiển thị nút chữ trực tiếp trên card nữa; đã áp cho card danh sách Projects/Clients/Teams/Members, cột mốc + công việc (chi tiết dự án), checklist + bình luận (chi tiết công việc), người liên hệ + hoạt động + ghi chú (chi tiết Lead/Client). Hành động cấp trang giữ nguyên. Quy ước đã ghi vào `docs/UI_GUIDELINES.md` mục 7. (2) Sửa tràn ngang trên mobile ở trang chi tiết dự án: tiêu đề dự án thiếu `min-w-0`/ngắt chữ khiến hàng header bị đẩy rộng hơn màn hình; thêm `min-w-0` + `break-words` cho tiêu đề và các giá trị ở khối tổng quan, nút tiêu đề công việc chặn rộng tối đa. (3) Ghi chú kèm theo: bản FIX-012 đã có trên main (PR #59) — nếu máy chạy không thấy thay đổi thì kiểm tra `git pull` đã cập nhật chưa và recreate container web (xem hướng dẫn trong PR).
- Acceptance Criteria: Chủ dự án mở app kiểm tra bằng mắt: mọi card có nút three-dot mở menu hành động đúng chức năng; trang chi tiết dự án trên mobile không còn thanh cuộn ngang. Typecheck + build PASS.
- Blockers: Không có.

## QA-006 — Bộ test quét cách ly dữ liệu giữa các agency (cross-tenant isolation sweep)
- Status: DONE
- Assignee: OpenCode · Reviewer: Chủ dự án
- Mô tả: Từ yêu cầu rà soát cơ chế cách ly tenant của chủ dự án (2026-11-25): các module test hiện có chỉ kiểm tra truy cập chéo ở vài endpoint chính (client/lead/project show + tham chiếu lạ khi tạo). QA-006 bổ sung `tests/Feature/Security/CrossTenantIsolationTest.php` quét TOÀN BỘ endpoint có nhận ID: đăng nhập bằng Owner của agency A rồi gọi mọi route theo ID của agency B (clients + contacts/notes/portal-accounts, leads + contacts/notes/activities/convert, projects + timeline/members/milestones/tasks/teams, tasks + comments/checklist, teams + members, users + roles/activation, invitations resend/revoke) — kỳ vọng 404; các ID con của B đặt dưới ID cha của A — kỳ vọng 404; tham chiếu bản ghi của B trong body — kỳ vọng 422 CROSS_TENANT_REFERENCE; danh sách không rò bản ghi của agency khác; Portal chỉ thấy project của đúng client mình. Kết quả chạy đầu: 10 test / 106 assertion PASS, toàn bộ suite 96 test PASS, Pint PASS — không phát hiện rò rỉ nào.
- Acceptance Criteria: File test nằm trong repo, chạy PASS trong suite; mọi endpoint có ID đều có ít nhất một probe truy cập chéo.
- Progress: 2026-11-25 — Muse đã viết + chạy PASS trên branch `qa/QA-006-cross-tenant-isolation`; chờ chủ dự án review + merge.
- Progress: 2026-11-25 — PR #54 đã merge SAU PR #55 (BE-009/DEC-018) nên file test v1 (viết theo mô hình cũ: `client_accounts`, `users.agency_id`) không còn chạy được trên main. PR dọn dẹp `fix/QA-006-remove-superseded-test` xoá file test v1 khỏi main; QA-006 v2 sẽ viết lại sweep theo mô hình membership (đọc route từ router) đúng thứ tự task đã duyệt. Kết quả quét v1 (không rò rỉ) vẫn là bằng chứng lịch sử của cơ chế cũ.
- Progress: 2026-11-26 — OpenCode viết QA-006 v2 theo mô hình membership (DEC-018/DEC-020): `tests/Feature/Security/CrossTenantIsolationTest.php`, 22 test / 98 assertion, toàn bộ suite 129 PASS, Pint PASS; không phát hiện rò rỉ.
- Blockers: Không có.

## QA-003 — Bộ test CRM/Lead theo CRM_CONTRACT + chạy thật trên BE-005
- Status: DONE
- Assignee: OpenCode · Reviewer: Muse
- Mô tả: Viết test case cho module CRM/Lead từ Acceptance Criteria của `docs/CRM_CONTRACT.md` (CRUD + filter, ma trận quyền `leads.*`, chuyển đổi Lead → Client gồm guard 409/422, notes, activities + due list, pipeline summary, contacts dùng chung, cô lập tenant) tại `tests/e2e/crm-lead.spec.ts`, rồi chạy thật sau khi BE-005 merge.
- Kết quả: Migrations BE-005 trên MySQL 8 (Docker) đạt; LeadModuleTest 16/16 PASS; Playwright 10 passed / 8 skipped — các skip do thiếu dữ liệu seed (user đa vai trò, agency thứ hai, lead đã convert sẵn), ghi nhận thành backlog mở rộng seed, không phải lỗi. Kèm verdict review bù BE-005: PASS → BE-005 chuyển DONE.
- Progress: PR #30 đã merge (2026-11-21); Muse review chéo ĐẠT; đóng DONE trong release 0.3.0 theo ngoại lệ F.2 (Muse bổ sung mục này vì OpenCode chưa từng tạo mục QA-003 trong TASK.md).

## FE-006 — Sửa lỗi double `/v1` trong getBackendApiUrl() (từ review bù FIX-004)
- Status: DONE
- Assignee: OpenCode · Reviewer: Muse
- Mô tả: Fallback `NEXT_PUBLIC_API_URL` (đang chứa `/v1`) bị nối thêm `/v1` khi gọi API khiến dev FE ngoài Docker sai path. Chuẩn hoá bằng `normalizeBackendBaseUrl()` (bỏ slash cuối + bỏ đúng một đoạn `/v1` cuối), giữ thứ tự ưu tiên INTERNAL_API_URL > NEXT_PUBLIC_API_URL > localhost; kèm 3 test hồi quy.
- Progress: PR #31 đã merge (2026-11-21); suite web 27/27 PASS, typecheck PASS; Muse review chéo ĐẠT; đóng DONE trong release 0.3.0 theo ngoại lệ F.2 (Muse bổ sung mục này vì OpenCode chưa từng tạo mục FE-006 trong TASK.md).

## BE-006 — Module Project Management (Nhóm 3) theo hợp đồng PROJECT_CONTRACT
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: be/BE-006-project-management · PR: (PR triển khai BE-006)
- Blocked by: —
- Acceptance Criteria: Đủ endpoints và quy tắc trong docs/PROJECT_CONTRACT.md: projects CRUD + lọc, project members, milestones, tasks CRUD + lọc + due list, task comments, checklist items, progress % tính lúc đọc, timeline dạng list, endpoint Portal chỉ-đọc, ma trận quyền projects.*/tasks.* theo DEC-016, cách ly tenant. Test: bộ test Feature cho module Project đạt, Pint PASS, OpenAPI cập nhật.
- Progress: Hợp đồng đã được chủ dự án duyệt theo đề xuất ngày 2026-11-22 và công bố trong PR #35 (DEC-016, đã merge). Muse đã triển khai xong trong PR này: 6 migration (projects, project_members, milestones, tasks, task_comments, task_checklist_items), projects/milestones/tasks CRUD + bộ lọc, members, timeline dạng list, progress % tính lúc đọc, task comments + checklist, endpoint Portal chỉ-đọc, ma trận quyền projects.*/tasks.* theo DEC-016 kèm scope Team Member (chỉ thấy project tham gia, chỉ sửa task được gán); bộ test toàn cục 72 passed, Pint PASS, OpenAPI 48 paths.
- Handoff: OpenCode review theo ma trận G.3 sau khi Muse mở PR triển khai. Task FE/QA cho Nhóm 3: ⏸ chờ BE-006 merge.

---
- Đóng task: DONE 2026-11-22 — QA-004 chạy thật PASS: `tests/e2e/project.spec.ts` (29 ca) trên Docker/MySQL 8 + seed demo. Minimal seed: 17 PASS / 12 SKIP (thiếu dữ liệu seed đa vai trò/agency thứ hai — ghi nhận backlog seed, không phải lỗi sản phẩm). Bật seed QA đầy đủ 7 vai: 29 PASS / 0 SKIP trong các lô an toàn rate-limit. Verdict review bù BE-006: PASS → BE-006 chuyển DONE theo thẩm quyền QA.

## FE-008 — Màn hình Project Management (Nhóm 3) theo PROJECT_CONTRACT
- Assignee: OpenCode · Level: L3 · Status: DONE
- Branch: fe/FE-008-project-management · PR: (mở PR vào main)
- Blocked by: BE-006 (đã merge)
- Acceptance Criteria: Bật mục Projects trên sidebar; màn hình danh sách Projects với bộ lọc client/trạng thái/người phụ trách/tìm kiếm, hiển thị client, trạng thái, % tiến độ kèm số task done/tổng; empty state; màn hình chi tiết Project với tổng quan, thanh tiến độ, Milestones kèm %, Members thêm/gỡ, Tasks lọc theo trạng thái/ưu tiên/người gán/milestone; chi tiết Task với mô tả/trạng thái/ưu tiên/hạn/người gán, checklist thêm/tick/xóa, comments thêm/xóa theo quyền; BFF route proxy tới /projects,/tasks; i18n namespace Projects EN/VI; quyền hiển thị theo DEC-016.
- Progress: OpenCode hoàn thành 2026-11-22: bật nav Projects, trang danh sách + chi tiết dự án + chi tiết công việc, BFF proxy routes, i18n Projects (U+FFFD vi.json = 0). Tự kiểm: pnpm typecheck PASS, pnpm build PASS (en/vi), pnpm test PASS (27). Responsive rà soát class cho 3 bề rộng (mobile 390, tablet 768, desktop 1280): sidebar drawer, grid sm:2 lg:3, form grid sm:2, filter wrap; chip/badge whitespace-nowrap; min-height vùng nội dung + empty state.
- Handoff: Chờ Muse review chéo (DEC-011); không tự merge.

## FE-010 — Màn hình Client Management (Nhóm 2) theo CLIENT_CONTRACT
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: fe/FE-010-client-screens · PR: (mở PR vào main)
- Blocked by: BE-004 (đã merge)
- Acceptance Criteria: Bật mục Clients trên sidebar + route guard; danh sách Clients với bộ lọc trạng thái/tag/người phụ trách/tìm kiếm, thẻ hiển thị trạng thái/loại/tag/người phụ trách/số tài khoản Portal, empty state; tạo Client (kèm Organization khi type=company, kèm tag_ids) và tạo Tag; chi tiết Client gồm tổng quan + sửa hồ sơ/trạng thái/người phụ trách/tags/organization, Contacts thêm/sửa/xoá + cờ người liên hệ chính, Notes nội bộ thêm/xoá theo quy tắc tác giả (hoặc Owner/Admin), Portal accounts tạo mới + khoá/mở; xoá Client chỉ Agency Owner; BFF proxy tới /clients, /tags, /users; i18n namespace Clients EN/VI; quyền hiển thị theo ma trận DEC-009.
- Progress: Muse hoàn thành 2026-11-24 (theo quy ước chủ dự án chốt 2026-11-23: Muse thay vai FE khi cần, OpenCode ưu tiên QA): bật nav Clients + route guard, trang danh sách + chi tiết Client, BFF routes, i18n Clients (vi.json U+FFFD = 0, dấu hiệu mã hoá đôi Ã = 0, đủ 70/70 key EN/VI). Tự kiểm: pnpm typecheck PASS, pnpm build PASS (en+vi), pnpm test PASS (27/27). Responsive rà soát class cho 3 bề rộng (mobile 390, tablet 768, desktop 1280): lưới thẻ sm:2 xl:3, form grid sm:2, filter wrap; chip/badge whitespace-nowrap; min-height vùng nội dung + empty state.
- Progress: Đã merge vào main và đóng gói trong bản 0.5.0.
- Handoff: Chờ chủ dự án nghiệm thu trực quan + merge (Muse không tự duyệt FE của chính mình); ca UI QA bổ sung khi OpenCode có quota.


---

## QA-004 — Bộ test Project Management theo PROJECT_CONTRACT + chạy thật trên BE-006
- Status: DONE
- Assignee: OpenCode · Reviewer: Muse
- Mô tả: Viết test case cho module Project Management từ Acceptance Criteria của `docs/PROJECT_CONTRACT.md` (CRUD project/milestone/task + bộ lọc, ma trận quyền 7 vai, cô lập tenant 404/422, progress %, timeline ordering, soft delete cascade, completed_at, endpoint Portal chỉ-đọc, token app/portal không dùng chéo) tại `tests/e2e/project.spec.ts`, rồi chạy thật sau khi BE-006 merge; bổ sung `tests/e2e/project-ui.spec.ts` cho UI FE-008.
- Kết quả: Migrations BE-006 trên MySQL 8 (Docker) đạt; Playwright API 29 ca — minimal demo seed 17 PASS / 12 SKIP (thiếu dữ liệu seed đa vai trò/agency thứ hai, ghi nhận backlog seed, không phải lỗi); seed QA đầy đủ 29 PASS / 0 SKIP trong các lô an toàn rate-limit. UI FE-008: `tests/e2e/project-ui.spec.ts` 5/5 PASS trên stack Docker (owner@demo.test). Kèm verdict review bù BE-006: PASS → BE-006 chuyển DONE.
- Progress: PR mở vào main chờ Muse review; CHANGELOG [Unreleased] QA & Fixes cập nhật.

---

## Inbox
*Mọi agent được thêm mục mới ở đây, không sửa mục của người khác. (Hiện chưa có mục nào.)*

- [QA-001 · 2026-11-20] `docs/CONVENTIONS.md:252` — dòng cuối "chốt stack backend + scope MVP — vẫn đang chờ, chưa bắt đầu code" đã lỗi thời sau DEC-001/DEC-004 và các PR #1–#4. Đề xuất chủ dự án/Muse sửa hoặc xoá dòng này qua PR `docs/` theo DEC-002; QA không tự sửa quy ước.
- [QA-001 · 2026-11-20] `docs/AUTH_CONTRACT.md:37-43,81-85` — DEC-008.3 chốt "Portal có quên mật khẩu, dùng chung cơ chế email" nhưng bảng endpoint Portal thiếu `POST /portal/auth/forgot-password` và `POST /portal/auth/reset-password`. Đề xuất Muse + chủ dự án chốt method/path/request/response + mã lỗi trước khi QA chạy test thật QA-002.
- [QA-002 · 2026-11-20] `apps/api/bootstrap/app.php` / `auth:sanctum`: sau logout hoặc đổi mật khẩu, token bị xoá khiến `GET /api/v1/auth/me` trả **500** (`Route [login] not defined`) thay vì 401 `UNAUTHENTICATED`. Cần cấu hình `redirectTo` trả null cho API hoặc xử lý unauthenticated JSON trong Authenticate middleware. Ảnh hưởng TC-AUTH-14, 15 (FAIL).
- [QA-002 · 2026-11-20] `apps/api` setup: thiếu `storage/framework/views` trên checkout sạch khiến forgot-password/reset-password (gửi mail markdown) trả 500 "Please provide a valid cache path"; cần tạo thư mục hoặc chạy `php artisan view:cache` trong entrypoint Docker.
- [QA-002 · 2026-11-20] `docs/AUTH_CONTRACT.md` vs `apps/api`: contract nội bộ ghi reset password dùng `new_password`, nhưng implementation/tests dùng `password` (Portal cũng dùng `password`). Cần Muse + chủ dự án thống nhất tên field.
- [QA-005 · 2026-11-24] FE-009: `apps/web/messages/{en,vi}.json` thiếu key `Shell.nav.team`, nên mở bất kỳ trang Team nào cũng log `MISSING_MESSAGE: Could not resolve 'Shell.nav.team'` (Sidebar). Cần bổ sung nhãn Team EN/VI và kiểm tra lại sidebar. Không chặn BE-007 (QA-005 UI vẫn PASS).
- [QA-005 · 2026-11-24] FE-009: form `accept-invitation` dùng `<label>` rời, không `htmlFor`/id nên `getByLabel` không truy cập được (lỗi accessibility + E2E). Cần gắn id/`htmlFor` (hoặc bọc input trong label). QA-005 tạm dùng selector vị trí.

## BE-007 — Module Team & Resource Management (Nhóm 4) theo hợp đồng TEAM_CONTRACT
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: be/BE-007-team-resource · PR: (PR triển khai BE-007)
- Blocked by: —
- Acceptance Criteria: Đủ endpoints và quy tắc trong docs/TEAM_CONTRACT.md: teams CRUD + thành viên, danh bạ nhân viên (users) + hồ sơ, gán/đổi vai, khoá/mở tài khoản (thu hồi token), invitations (mời/accept/resend/thu hồi, token hash, hạn 7 ngày), gán project theo team kiểu snapshot (via_team_id), GET /workload-lite, ma trận quyền teams.*/users.*/invitations.* theo DEC-017 kèm giới hạn Admin, cách ly tenant. Test: bộ test Feature cho module Team đạt, Pint PASS, OpenAPI cập nhật.
- Progress: Hợp đồng đã được chủ dự án duyệt theo đề xuất ngày 2026-11-22 và công bố trong PR #40 (DEC-017, đã merge). Muse đã triển khai xong trong PR này: 4 migration (teams + team_user, invitations, users.job_title/phone, project_members.via_team_id), teams CRUD + thành viên, danh bạ nhân viên + quản trị tài khoản (đổi vai, khoá/mở kèm thu hồi token, giới hạn Admin theo DEC-017), invitations (token hash, hạn 7 ngày, accept công khai, resend/thu hồi), gán project theo team kiểu snapshot, GET /workload-lite; bộ test toàn cục 86 passed, Pint PASS, OpenAPI 63 paths.
- QA: QA-005 chạy thật 2026-11-24 trên Docker/MySQL 8 + seed demo đầy đủ — 21/21 PASS (16 API + 5 UI), 0 SKIP, 0 FAIL. Verdict PASS → BE-007 chuyển DONE theo thẩm quyền QA.
- Handoff: OpenCode review theo ma trận G.3 sau khi Muse mở PR triển khai. Task FE/QA cho Nhóm 4: BE-007 đã merge và QA-005 PASS.

---

## FE-009 - Màn hình Team & Resource (Nhóm 4) theo TEAM_CONTRACT
- Assignee: OpenCode · Level: L3 · Status: DONE
- Branch: fe/FE-009-team-resource · PR: (mở PR vào main)
- Blocked by: BE-007 (đã merge)
- Acceptance Criteria: Thêm mục Team sidebar + route guard; Members danh bạ với lọc vai trò/team/trạng thái/tìm kiếm, chi tiết nhân viên với sửa hồ sơ, đổi vai, khoá/mở; Teams CRUD + thành viên; Invitations danh sách + form mời mới (email + vai trò, ẩn Owner/Admin theo quyền) + resend/revoke; Workload theo người; trang công khai nhận lời mời; bổ sung team assignment vào chi tiết Project (added/removed/kept); BFF proxy; i18n Teams EN/VI.
- Progress: OpenCode hoàn thành 2026-11-22: trang members/teams/invitations/workload, chi tiết member/team, accept-invitation công khai, BFF routes, i18n Teams (U+FFFD=0, Ã=0). Tự kiểm: typecheck PASS, build PASS (en+vi), tests PASS. Responsive rà soát class ở 3 bề rộng (390/768/1280).
- Progress: Muse hoàn thiện + review chéo 2026-11-23 (theo quy ước chủ dự án: Muse thay vai FE khi cần, OpenCode ưu tiên QA): thay ô nhập ID thô bằng ô chọn team (chi tiết Project) và ô chọn thành viên (chi tiết Team), i18n toàn bộ chuỗi cứng còn lại (Projects.teamAssignment, confirm xoá team/thu hồi lời mời), map lỗi accept-invitation theo error.code thay vì dò chuỗi message, xoá file tạm apps/api/seed_qa_tmp.php khỏi branch. Tự kiểm lại: typecheck PASS, build PASS (en+vi), test PASS; vi.json U+FFFD=0, Ã=0.
- Handoff: Chờ Muse review chéo (DEC-011); không tự merge.

---

## FE-011 — Màn hình CRM / Lead (Nhóm 1) theo CRM_CONTRACT
- Assignee: Muse · Level: L3 · Status: DONE
- Branch: fe/FE-011-lead-screens-v2 · PR: (mở PR vào main; phát hành lại từ main sau khi PR #44 merge, thay thế PR #45)
- Blocked by: BE-005 (đã merge)
- Acceptance Criteria: Bật mục Leads trên sidebar + route guard; board Pipeline Kanban theo DEC-013 (4 cột trạng thái cố định new/contacted/qualified/unqualified, kéo-thả đổi trạng thái, thẻ lead có giá trị ước tính/nguồn/người phụ trách) + dải tổng hợp pipeline (số lead + tổng giá trị theo trạng thái, từ /leads/pipeline-summary) + danh sách follow-up đến hạn (/lead-activities/due); bộ lọc tìm kiếm/nguồn/người phụ trách; tạo Lead; chi tiết Lead gồm tổng quan + sửa hồ sơ (khoá trường chính sau khi convert), Contacts dùng chung thêm/sửa/xoá + cờ chính, Notes nội bộ theo quy tắc tác giả, Activities thêm/đánh dấu xong/mở lại/xoá, chuyển đổi Lead → Client (chọn người phụ trách; gặp 422 DUPLICATE_CLIENT_CANDIDATE thì cảnh báo + nút force convert; 409 hiển thị đã chuyển đổi; thành công chuyển sang trang Client); BFF proxy tới /leads, /lead-activities; i18n namespace Leads EN/VI; quyền hiển thị theo ma trận DEC-014 (leads.*).
- Progress: Muse hoàn thành 2026-11-24 (theo quy ước chủ dự án chốt 2026-11-23: Muse thay vai FE khi cần, OpenCode ưu tiên QA): bật nav Leads + route guard, board Kanban + chi tiết Lead, BFF routes, i18n Leads (vi.json U+FFFD = 0, dấu hiệu mã hoá đôi Ã = 0, đủ 82/82 key EN/VI). Tự kiểm: pnpm typecheck PASS, pnpm build PASS (en+vi), pnpm test PASS (27/27). Responsive rà soát class cho 3 bề rộng (mobile 390, tablet 768, desktop 1280): board grid md:2 xl:4, form grid sm:2, filter wrap; chip/badge whitespace-nowrap; min-height vùng nội dung + empty state.
- Progress: Đã merge vào main và đóng gói trong bản 0.5.0.
- Handoff: Chờ chủ dự án nghiệm thu trực quan + merge (Muse không tự duyệt FE của chính mình); ca UI QA bổ sung khi OpenCode có quota.
## QA-005 — Bộ test Team & Resource theo TEAM_CONTRACT + chạy thật trên BE-007
- Status: DONE
- Assignee: OpenCode · Reviewer: Muse
- Mô tả: Viết test case từ Acceptance Criteria của `docs/TEAM_CONTRACT.md` (teams CRUD + thành viên + ma trận quyền, directory/hồ sơ/lọc, đổi vai hiệu lực ngay + giới hạn Admin/Owner, activation thu hồi token, invitation lifecycle gồm expired/resend/revoke, snapshot team→project added/removed/kept, workload-lite, cô lập tenant 404/422) tại `tests/e2e/team.spec.ts`; bổ sung `tests/e2e/team-ui.spec.ts` cho UI FE-009 (Members + lọc, Teams list, chi tiết team + members, Workload, accept-invitation token sai). Chạy thật trên Docker/MySQL 8 với seed demo đầy đủ (owner/admin/sales/PM/accountant/team member + agency thứ hai, Mailpit bật).
- Kết quả: API **16/16 PASS**, UI **5/5 PASS** — tổng **21 PASS / 0 SKIP / 0 FAIL**. Các ca API gồm TC-TEAM-01…16 (duplicate name 422, PM tạo nhưng không xoá được team, Sales chỉ đọc, Team Member chỉ thấy team của mình + team khác 404, member idempotent + cross-tenant 422/404, lọc directory + open task count, đổi vai hiệu lực ngay trên token cũ, Admin không quản Admin, Owner invariant 403/422, deactivate thu hồi token + `ACCOUNT_DISABLED` + reactivate, invitation pending/registered/Owner-role/Admin guards, accept + login đúng vai, second accept 422, invalid token 404, expired 422 `INVITATION_EXPIRED`, resend vô hiệu token cũ, revoke giết link, snapshot không lan truyền thành viên mới, detach giữ người có task + `via_team_id=null`, workload + Team Member chỉ thấy dòng mình, cô lập tenant). Mail invitation token lấy qua Mailpit; tài khoản mời là disposable, không sửa tài khoản seed dùng chung. Verdict: PASS → BE-007 DONE.
- Ghi nhận ngoài phạm vi (FE-009, không chặn BE-007): thiếu message `Shell.nav.team` khiến web log `MISSING_MESSAGE` trên các trang Team; label form accept-invitation không gắn với input (test dùng selector vị trí). Đã ghi Inbox.
- Progress: PR mở vào main chờ Muse review; CHANGELOG `[Unreleased]` → QA & Fixes đã cập nhật; không bump VERSION (0.5.0 do prompt đóng gói riêng).
- Progress: Đã merge vào main và đóng gói trong bản 0.5.0.
- Handoff: Muse review PR; không tự merge.

---

## BE-009-DEC018 — Tái cấu trúc danh tính: một identity cho nhiều agency (DEC-018)
- Ghi chú đổi tên (FIX-081, 2026-12-02): heading này trước đây là `## BE-009` — trùng ID với BE-009 Workflow & Notifications. Đổi thành `BE-009-DEC018` để mỗi ID trong TASK.md là duy nhất; nội dung task bên dưới giữ nguyên không đổi. Xem DEC-018 và DEC-037.
- Assignee: Muse · Level: L5 (DEC-018) · Status: DONE
- Branch: be/BE-009-identity-memberships · PR: (Muse mở PR vào main, chờ chủ dự án review)
- Blocked by: —
- Acceptance Criteria: Schema memberships + membership_role (CHECK constraint kind/client_id, unique theo agency/user/kind/client); users bỏ agency_id/job_title/phone, thêm last_membership_id; bỏ role_user + client_accounts; token gắn agency_id + membership_id; Tenant context fail-closed (TenantContextMissing) + ResolveTenant kiểm tra membership mỗi request (MEMBERSHIP_INACTIVE, AGENCY_LOCKED); login/select-agency/switch-agency cho cả app và Portal trên một danh tính; selection token chỉ dùng được cho select/switch; Portal gộp vào identity (bỏ provider clients); invitations liên kết identity có sẵn (ALREADY_MEMBER, STAFF_CLIENT_MEMBERSHIP_CONFLICT); xoá client vô hiệu hoá client memberships + thu hồi token; toàn bộ test cũ thích ứng + test mới cho các kịch bản DEC-018; Pint PASS; DEC-018 ghi vào DECISIONS.md; AGENTS.md bổ sung quy tắc tenant.
- Progress: Muse triển khai xong 2026-11-25: 5 migration mới, Tenant v2 fail-closed, ResolveTenant + ưu tiên middleware trước SubstituteBindings, auth app/Portal viết lại theo login/select/switch, directory/workload/invitations/portal-accounts thích ứng theo membership, DemoDataSeeder + factory viết lại (giữ nguyên tài khoản demo). Tự kiểm: toàn bộ suite 94 passed (87 cũ đã thích ứng + 7 test mới MultiAgencyIdentityTest), Pint PASS.
- Handoff: DỪNG chờ chủ dự án review PR này; không bắt đầu BE-010 trước khi BE-009 được merge.

---

## BE-010 — Hoàn thiện membership: invitations v2 + portal invite-link + Owner-invariant tests
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: OpenCode (QA)
- Mô tả: Ba luồng theo kế hoạch đã được chủ dự án duyệt 2026-11-25, hiệu lệnh bắt đầu + chốt mẫu email 2026-11-26 (DEC-020). (1) Invitations v2: người được mời đã có danh tính thì chấp nhận bằng cách đăng nhập rồi xác nhận (không đặt mật khẩu lần hai) — chưa đăng nhập trả 403 INVITATION_LOGIN_REQUIRED, đăng nhập bằng danh tính khác trả 403 INVITATION_IDENTITY_MISMATCH; email mới giữ luồng công khai đặt tên + mật khẩu; thêm GET /invitations/preview cho màn hình xác nhận. (2) Portal invite-link thay DEC-009 điểm 6: cấp quyền Portal cho email mới = gửi invitation kind=client (link tự đặt mật khẩu, dùng lại mẫu email lời mời, câu chữ link đổi cho Portal); email đã có danh tính = tạo membership client ngay như cũ; Q3 chặn ở mọi điểm tạo membership. (3) Bất biến Owner: thêm POST /ownership/transfer (chỉ Owner; gỡ vai Owner khỏi membership cũ + gán cho membership mới trong MỘT transaction, thu hồi token cả hai); test bao phủ transfer, giới hạn Admin, và cascade xoá client → vô hiệu membership Portal + thu hồi token.
- Acceptance Criteria: toàn bộ suite PASS trên SQLite VÀ MySQL (107 test sau BE-010); migrate:fresh sạch trên MySQL 8; Pint PASS; các ca cốt lõi trong InvitationV2Test + OwnerInvarianceTest đều xanh; hợp đồng bổ sung ghi ở docs/TEAM_CONTRACT.md §8; DEC-020 ghi vào DECISIONS.md. Không bump VERSION.md.
- Blockers: Không có.

- Assignee: Muse · Level: L3 · Status: BLOCKED
- Branch: (chưa tạo)
- Blocked by: ⏸ chờ BE-009 merge
- Acceptance Criteria: Luồng invitation khớp danh tính đầy đủ (mời người đã có identity ở agency khác, ALREADY_MEMBER xử lý trọn vẹn); Portal chuyển sang link mời đặt mật khẩu thay cho agency đặt mật khẩu (thay đường parity của BE-009); bộ test Owner-invariant (Owner duy nhất, không tự hạ/xoá Owner qua membership); trau chuốt directory (job_title/phone theo membership hiển thị đủ các màn phụ).
- Handoff: Chỉ bắt đầu sau khi BE-009 merge và chủ dự án ra hiệu.
## FE-019 — Chuẩn hoá hiển thị dữ liệu: table desktop + skeleton (DEC-021)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: Chủ dự án (nghiệm thu trực quan)
- Mô tả: Áp dụng quy ước DEC-021 (docs/UI_GUIDELINES.md §3 + §9) cho toàn bộ màn danh sách hiện có, làm TRƯỚC FE-014/FE-015 để các màn mới sinh ra đúng chuẩn. Phần table: dựng component table dùng chung (kẻ ngang mảnh, header dính, hover dòng, max-width + ellipsis từng cột, menu kebab cho hành động của dòng) và chuyển các màn đủ điều kiện (≤6 cột cốt lõi, nội dung ngắn): danh bạ Members, Workload, danh sách Clients, danh sách Projects, danh sách Task trong trang chi tiết project. Giữ card: Portal phía khách, thẻ Team, timeline hoạt động/ghi chú, Kanban CRM. Mobile giữ nguyên card ở mọi màn (hai cách trình bày theo breakpoint, tái dùng component card hiện có). Phần skeleton: dựng component Skeleton dùng chung + bản sao skeleton cho từng loại thẻ/dòng; áp dụng cho tải lần đầu/chuyển trang ở mọi vùng dữ liệu; đổi filter/phân trang giữ dữ liệu cũ (placeholderData) kèm chỉ dấu tải nhẹ; tôn trọng prefers-reduced-motion.
- Acceptance Criteria: Không màn danh sách nào tràn/cuộn ngang trên desktop ở các bề rộng nghiệm thu (1280/1024); mọi vùng dữ liệu có skeleton khớp hình học nội dung thật (layout không xê dịch khi dữ liệu về); typecheck + build PASS; Chủ dự án nghiệm thu trực quan từng màn.
- Progress: 2026-11-26 — PR #71 + #72 đã merge; Muse hoàn thành FE-019 trên branch fe/FE-019-data-display (component DataTable + Skeleton dùng chung, chuyển 5 bề mặt: Clients, Projects, Members, Workload, Tasks trong chi tiết project); PR #73 đã merge vào main, chủ dự án đang nghiệm thu lại ở chế độ production (WEB_MODE).
## CHORE-001 — Chuyển chế độ dev/production cho web bằng biến môi trường WEB_MODE
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: Muse · Reviewer: Chủ dự án
- Mô tả: `docker-compose.yml` trước đây hard-code service web chạy `pnpm dev` — chế độ dev biên dịch từng trang theo từng locale ngay khi điều hướng nên nghiệm thu luôn thấy chuyển trang chậm (chủ dự án phản ánh nhiều lần, log lúc nghiệm thu FE-019 xác nhận `next dev` + Compiling liên tục). Nay web nhận biến `WEB_MODE` (mặc định `dev`): `WEB_MODE=prod docker compose up -d web` sẽ build production + `pnpm start` phục vụ nghiệm thu; không đặt biến thì giữ nguyên hành vi dev cũ. Chủ dự án duyệt mở chore 2026-11-26.
- Acceptance Criteria: `docker compose config` render đúng cả hai chế độ; chạy prod thì log không còn Compiling khi chuyển trang; mặc định (không biến) vẫn là dev như cũ.

## FE-014 — Màn hình chọn agency + bộ chuyển agency (DEC-018)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: OpenCode · Reviewer: Muse
- Progress: 2026-11-26 — OpenCode hoàn thành trên branch `fe/FE-014-agency-selection` (commit f6985eb, 19 files): `LoginResult` dạng `requiresSelection`; BFF route `select-agency` / `switch-agency` / `memberships` theo mẫu proxy hiện có; selection token lưu riêng ở sessionStorage (`auth_selection`), không bao giờ ghi vào cookie `app_token`, BFF login chỉ set cookie ở kết cục có session thật; trang `/select-agency` khung L2 Card trung tâm (tự về `/login` khi không có selection token; token hết hạn/API lỗi thì hiện thông báo rồi về `/login`); `AgencySwitcher` ngay dưới logo sidebar (1 membership = tên tĩnh; 2+ = menu, chip vai trò một dòng, đánh dấu agency hiện tại, chuyển xong tải lại `/dashboard`); thông báo `NO_ACTIVE_MEMBERSHIP` và i18n EN/VI đầy đủ. Kiểm chứng phía OpenCode: build + typecheck PASS, vitest 17/17 PASS, tinker kiểm chứng 3 kết cục đăng nhập + switch rotate/revoke token. Muse đã review code trên branch và hợp nhất thủ công TASK/CHANGELOG/messages với main hiện tại (branch dựa trên main cũ trước PR #78/#79/#80 — entry FE-014 tự tạo của OpenCode được thay bằng entry chính thức này, giữ nguyên nội dung Progress). Chờ chủ dự án nghiệm thu bằng mắt (gộp cùng đợt nghiệm thu FIX-021) và merge.
- Status: TODO
- Assignee: OpenCode · Reviewer: Muse
- Mô tả: Bổ sung phía FE cho các luồng danh tính đa agency đã có ở BE-009 mà FE chưa có giao diện. (1) Màn hình chọn agency: khi đăng nhập trả về selection token (identity có nhiều membership staff và chưa có agency dùng gần nhất để tự chọn), hiển thị danh sách membership (tên agency + vai trò) để người dùng chọn, gọi POST /auth/select-agency rồi vào app; selection token hết hạn (30 phút) hoặc vào thẳng route khi không có selection token thì quay về đăng nhập. (2) Bộ chuyển agency trong khung app: hiển thị agency hiện tại ở khu vực sidebar/user, mở danh sách từ GET /auth/memberships, chọn agency khác gọi POST /auth/switch-agency, thay token và tải lại dữ liệu theo agency mới; identity chỉ có 1 membership thì chỉ hiện tên agency, không có menu chuyển. (3) Đăng nhập gặp 403 NO_ACTIVE_MEMBERSHIP phải hiện thông báo rõ ràng trên form (khóa i18n mới, EN + VI). Portal không thuộc task này (luồng chọn agency phía Portal để task sau nếu chủ dự án yêu cầu).
- Acceptance Criteria: identity có 2 membership staff đăng nhập thấy màn hình chọn agency, chọn xong vào đúng dữ liệu của agency đã chọn; chuyển agency bằng switcher thì toàn bộ dữ liệu đổi theo, không còn dữ liệu của agency cũ; các tài khoản demo (1 membership) đăng nhập thẳng như hiện tại, không thấy màn hình chọn; khóa i18n EN/VI đầy đủ, không khóa lơ lửng; typecheck + build PASS.

## FE-015 — Màn hình chấp nhận lời mời v2 + quản lý truy cập Portal (DEC-020)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: OpenCode · Reviewer: Muse
- Progress: 2026-11-26 — OpenCode hoàn thành trên branch `fe/FE-015-invitation-accept-v2` (từ main sau PR #81): BFF proxy `preview` nội bộ + Portal; trang `/accept-invitation` và `/portal/accept-invitation` đều preview token rồi rẽ 4 trạng thái (email mới đặt mật khẩu + tự đăng nhập, identity có sẵn yêu cầu đăng nhập qua `redirectTo`, identity trùng xác nhận không hỏi password, identity khác báo lỗi rõ ràng); login nội bộ/Portal nhận `returnTo` đã sanitize; middleware cho phép mở trang mời Portal mà không bị redirect; chi tiết khách hàng bỏ form password ban đầu, cấp cho email mới → lời mời pending, email có identity → tài khoản active ngay, xử lý `INVITATION_PENDING` / `EMAIL_ALREADY_REGISTERED`. Kiểm chứng: typecheck PASS, vitest 22/22 PASS, next build PASS (64 routes), i18n EN/VI 558 khóa khớp + không khóa lơ lửng, 19 ca HTTP/tinker qua BFF (4 trạng thái nội bộ + 4 trạng thái Portal + cấp lại pending + identity có sẵn active). Chờ review/merge; KHÔNG đụng BE/migration/seed/contract, không làm ownership transfer.
- Mô tả: Cập nhật phía FE theo hợp đồng invitations v2 của BE-010 (DEC-020). (1) Trang chấp nhận lời mời (nội bộ + Portal): đọc GET /invitations/preview theo token và hiển thị đúng theo trạng thái — email mới: form tên + mật khẩu như hiện tại; email đã có identity nhưng chưa đăng nhập: hướng dẫn đăng nhập rồi quay lại xác nhận (API trả 403 INVITATION_LOGIN_REQUIRED nếu accept trực tiếp); đã đăng nhập đúng identity: màn hình xác nhận tham gia agency (không hỏi mật khẩu); đăng nhập bằng identity khác: thông báo lỗi INVITATION_IDENTITY_MISMATCH rõ ràng. (2) Quản lý truy cập Portal ở trang chi tiết khách hàng: khớp với hành vi mới của BE-010 — cấp quyền cho email mới tạo lời mời đang chờ (hiển thị trạng thái pending thay vì tài khoản đã kích hoạt), cấp cho email đã có identity thì thành viên Portal xuất hiện ngay; thông điệp EN + VI cho các trạng thái. Luồng chuyển quyền Owner (POST /ownership/transfer) chưa có giao diện — chỉ bổ sung vào task này nếu chủ dự án chỉ định vị trí hiển thị.
- Acceptance Criteria: cả 4 trạng thái chấp nhận lời mời hiển thị đúng ở trang nội bộ và trang Portal; cấp quyền Portal cho email mới thấy trạng thái lời mời đang chờ, cho email có sẵn thấy truy cập hiệu lực ngay; không còn luồng đặt mật khẩu ban đầu cho khách ở phía FE; khóa i18n EN/VI đầy đủ; typecheck + build PASS.
- Blockers: none (FE-014 đã merge qua PR #81).

## QA-007 — Kiểm thử hồi quy các luồng danh tính đa agency (DEC-018 + DEC-020)
- Status: DONE
Progress: 2026-11-27 — Đóng gói trong release 0.7.0.
- Assignee: OpenCode · Reviewer: Muse
- Mô tả: Bộ test cho các luồng danh tính đã lên FE ở FE-014/FE-015: đăng nhập identity nhiều membership (màn hình chọn agency, tự chọn theo agency dùng gần nhất), chuyển agency không rò rỉ dữ liệu chéo trên giao diện và API, 4 trạng thái chấp nhận lời mời v2, cấp quyền Portal bằng liên kết mời. Ưu tiên test API/PHPUnit cho logic BE đã có và bổ sung ca UI (Playwright hoặc Vitest theo hạ tầng hiện có) cho các màn hình mới ở mức khả thi; phát hiện rò rỉ dữ liệu chéo thì DỪNG và báo cáo, không tự sửa BE.
- Acceptance Criteria: bộ test chạy PASS toàn bộ cùng suite hiện tại; báo cáo liệt kê đủ các ca theo từng luồng; không sửa code BE/FE trong task này.
- Progress: 2026-11-26 — OpenCode thêm `tests/e2e/multi-agency-identity.spec.ts` (5 ca API: login đa membership trả selection token, select-agency cấp token đúng membership, select membership không thuộc identity -> 404, switch-agency thu hồi token cũ, Portal login client membership); chạy PASS cùng suite Playwright. Không sửa code BE/FE.
- Progress: 2026-11-26 — Bổ sung QA-007: tách 5 ca API thành test() độc lập; kiểm tra bao phủ PHPUnit hiện có (MultiAgencyIdentityTest, InvitationV2Test, ClientModuleTest, CrossTenantIsolationTest) — các ca còn lại đã được phủ ở tầng PHPUnit, không viết trùng; thêm Playwright ca không cần token thô. Playwright suite PASS (5/5) khi chạy tuần tự; PHPUnit 129 PASS; Pint PASS.
- Progress: 2026-11-26 — Bổ sung cuối QA-007: thêm PHPUnit `LastMembershipAutoSelectTest` (đăng nhập lại tự chọn agency theo last_membership_id); thêm guard skip trong spec Playwright khi identity chưa đủ 2 membership. PHPUnit PASS; Playwright PASS trên môi trường có fixture.
- Blockers: chờ FE-014 + FE-015 merge.

## BE-040 — BI-1a backend: Lợi nhuận & Dòng tiền (DEC-044)
- Assignee: Muse (backend lead) · Level: L3 · Status: DONE
- Branch: feat/BE-040-bi1-backend · PR: —
- Blocked by: — (đặc tả BI-1 đã chốt 2026-12-16)
- Nguồn: DEC-044 + đặc tả `dac-ta-bi-1-loi-nhuan-dong-tien.md` mục 11 sáu quyết định chủ dự án.
- Phạm vi: API `/bi/profitability/projects|clients`, `/bi/cash-flow`, `/bi/receivables/aging`, `/bi/data-quality`, drill-down hoá đơn/thanh toán/giờ/chi phí, CSV bốn bảng; nháp tách riêng + nhắc nháp tồn đọng; markup chi hộ vào lợi nhuận; kỳ mặc định 6 tháng + so sánh kỳ trước + lợi nhuận trọn đời; tuổi nợ 1–30/31–60/61–90/trên 90; tiền tệ trục gốc không viết lại lịch sử; tiền lợi nhuận Owner-only áp API/drill-down/CSV; contract `docs/BI_CONTRACT.md`; không migration.
- Acceptance Criteria: PHPUnit toàn suite PASS gồm test đối chiếu số tính tay, rò rỉ quyền và khớp tổng–drill-down; Chủ dự án nghiệm thu gộp cùng BI-1b.
