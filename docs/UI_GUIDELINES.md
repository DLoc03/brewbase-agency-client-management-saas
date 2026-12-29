# Quy ước giao diện (UI Guidelines) — Agency & Client Management SaaS

Tài liệu ràng buộc cho mọi công việc Frontend của dự án, theo DEC-013. Mọi agent làm Frontend (OpenCode, Muse khi kiêm nhiệm, hoặc agent mới tham gia sau này) phải đọc và tuân thủ tài liệu này trước khi dựng hoặc sửa bất kỳ màn hình nào. Chủ dự án là người nghiệm thu UI trực tiếp bằng mắt — phần lớn các lỗi dưới đây chỉ nhìn thấy khi nghiệm thu, nên agent phải tự kiểm trước ở nhiều bề rộng màn hình rồi mới báo cáo.

## 1. Hướng thiết kế đã chốt (DEC-013)

- Style chính của ứng dụng nội bộ: mẫu **A — Classic Sidebar** (sidebar điều hướng + nội dung sáng, trên nền shadcn/ui + Tailwind, design tokens thống nhất toàn app).
- Màn hình CRM: mẫu **D — Pipeline** (Kanban theo giai đoạn lead).
- Khu Client Portal: hơi hướng mẫu **C — Bento Thân Thiện** (thoáng, bo góc lớn, thân thiện với khách hàng).
- Không tự ý đổi bố cục khung, mật độ hiển thị hay phong cách component theo từng màn hình; cần thay đổi thì đề xuất lên chủ dự án + Muse chốt (L3).
- Component UI mặc định là bản tự chế trong `apps/web/src/components/ui/` theo phong cách shadcn (design tokens của app); shadcn/ui (Radix) chỉ là lựa chọn theo từng component khi bản tự chế không đạt yêu cầu — dùng "linh động", không chuyển đổi hàng loạt, và trình chủ dự án duyệt theo từng trường hợp (DEC-024).

## 2. Tương thích nhiều loại màn hình (responsive)

- Mọi màn hình phải dùng tốt ở các bề rộng phổ biến, từ điện thoại tới desktop: không vỡ bố cục, không tràn ngang ngoài ý muốn, không che khuất nội dung.
- **Trên mobile, nút bấm chiếm toàn chiều rộng → nhãn phải CĂN GIỮA**: khi một button có `width: 100%` (full-width) trên mobile, nội dung chữ (label) phải được căn giữa theo trục ngang ( `text-center` hoặc `justify-center`). Áp dụng cho các nút submit, nút xác nhận, và các nút hành động chính trong giao diện Client Portal và Portal.
- Tự kiểm tra ít nhất ở 3 bề rộng đại diện (nhỏ, trung bình, lớn) trước khi báo cáo hoàn thành.

## 3. Hiển thị dữ liệu danh sách: table trên desktop, card trên mobile (DEC-021, chủ dự án chốt 2026-11-26)

- **Desktop — ưu tiên table** khi đủ cả 3 điều kiện: (a) số cột cốt lõi ≤ 6 (không tính cột menu kebab hành động); (b) nội dung từng ô ngắn (mã, tên, ngày, số tiền, chip trạng thái); (c) dữ liệu mang tính quét / so sánh giữa các dòng. Table theo phong cách hiện đại: chỉ kẻ ngang mảnh giữa các dòng, header dính khi danh sách dài, hover sáng dòng; hành động của từng dòng thu vào menu kebab theo §7 (áp dụng cho cả dòng table).
- **Chiều ngang bị khống chế tuyệt đối**: mỗi cột có max-width rõ ràng, nội dung dài phải rút gọn bằng ellipsis trong một dòng. Table KHÔNG bao giờ tràn hay phải cuộn ngang trên desktop. Nếu có cột phụ vượt ngưỡng: hoặc đưa cột phụ sang vùng chi tiết / dòng mở rộng, hoặc toàn bộ danh sách chuyển sang card.
- **Desktop — dùng card** khi: số cột cốt lõi vượt 6, nội dung dài hoặc không đồng nhất (mô tả, ghi chú), hoặc bản ghi cần trình bày trực quan riêng (thanh tiến độ, ảnh). Nấc trung gian: table giữ cột cốt lõi + dòng mở rộng để xem phần còn lại.
- **Mobile: luôn hiển thị card** cho mọi danh sách — cùng một dữ liệu, hai cách trình bày theo breakpoint.
- **Header của table** (DEC-022): cỡ chữ 11px, in hoa, khóa đúng một dòng (nowrap) và cắt ellipsis khi vượt bề rộng cột — tiêu đề cột dài không được xuống dòng làm phình chiều cao hàng header.
- **Một khối dữ liệu = một cấp viền** (DEC-022): khi table hoặc card nằm bên trong một section đã có khung viền, phần tử bên trong phải bỏ khung riêng — table chỉ giữ đường kẻ ngang mảnh giữa các dòng (DataTable với `framed={false}`), các item trong section phân tách bằng divider mảnh thay vì bọc viền từng item. Nút bấm và ô nhập liệu giữ viền vì là control nhập liệu, không phải khối dữ liệu.
- **Click dòng/card vào chi tiết** (DEC-023): mọi dòng table và card dữ liệu có trang chi tiết đều click toàn bộ dòng/card để vào chi tiết; tiêu đề là chữ thường, không dựng nút/link riêng trong dòng. Ngoại lệ: card Kanban CRM (kéo–thả đổi giai đoạn) giữ điều hướng qua tiêu đề.
- Mục này thay thế cách tiếp cận "card là mặc định" trước đây. Ngưỡng 6 cột là mức tạm: Chủ dự án nghiệm thu thực tế rồi quyết định chỉnh sau. Quy ước áp dụng ngược cho mọi màn danh sách đã làm (task FE-019) và là chuẩn cho mọi màn mới.

## 4. Độ tương phản của chữ

- Chữ trong các section, card và button phải hiển thị rõ, dễ đọc, tương phản tốt với nền.
- Không để chữ quá chìm/quá nhạt; kiểm tra cả trạng thái hover, disabled và chữ phụ — vẫn phải đọc được.

## 5. Chip và badge trạng thái/danh mục

- Nội dung trong chip/badge luôn nằm trên **một dòng duy nhất**, không được xuống dòng làm chip cao lên, vì sẽ phá vỡ sự cân đối chiều cao giữa các hàng dữ liệu.
- Nhãn dài phải được đặt tên ngắn lại hoặc cắt bằng ellipsis; chiều cao chip đồng nhất trong cùng một danh sách.
- Không chỉ trạng thái: **mức độ ưu tiên** (priority) và mọi giá trị phân mức tương tự cũng hiển thị dạng chip màu ngữ nghĩa (DEC-022) — dùng helper `priorityBadgeClass` trong `lib/status-colors.ts` (urgent đỏ, high đỏ hồng, medium hổ phách, low xám), cùng vỏ chip với chip trạng thái.
- Mọi giá trị trạng thái hiển thị cho người dùng phải là **nhãn đã dịch qua khóa i18n** và trình bày dạng chip màu — KHÔNG bao giờ hiện enum thô của API (ví dụ `changes_requested`, `in_progress`) hay khóa i18n thô lên màn hình.

## 6. Ổn định chiều cao và trạng thái rỗng

- Khu vực nội dung cần có chiều cao tối thiểu (min-height) hợp lý để khi dữ liệu chưa có, footer/khung trang **không bị nhảy lên**.
- Màn hình chưa có dữ liệu phải hiển thị empty state có chủ đích, giữ nguyên khung, thay vì trang trắng sụp khung.

## 7. Hành động trên card dữ liệu (FIX-013, chủ dự án chốt 2026-11-25)
- Mọi hành động của một card dữ liệu (Sửa, Xoá, Đánh dấu xong, ...) phải thu gọn vào **một nút icon three-dot (kebab menu)** ở góc card — dùng component dùng chung `ActionMenu` (`components/ui/ActionMenu.tsx`) — bấm vào mới hiện danh sách hành động. KHÔNG hiển thị các nút chữ Sửa/Xoá trực tiếp trên card: khi số hành động tăng lên, card sẽ rối và thay đổi kích thước.
- Quy ước áp dụng cho toàn bộ card dữ liệu (danh sách dự án/khách hàng/nhóm/thành viên, cột mốc, công việc, checklist, bình luận, người liên hệ, hoạt động, ghi chú). Hành động cấp trang (nút Xoá ở header trang chi tiết, nút Sửa mở form của section) không thuộc quy ước này.
- Menu kebab chỉ chứa hành động thật (Sửa, Xoá, ...), KHÔNG chứa mục điều hướng "Chi tiết" — điều hướng vào chi tiết đi bằng click toàn bộ dòng/card theo §3 (DEC-023). Danh sách không còn hành động nào trên dòng thì bỏ hẳn cột kebab.
- Mục hành động nguy hiểm (Xoá) hiển thị chữ đỏ trong menu.

- **Nút nguy hiểm mềm (danger soft)**: khi một thao tác huỷ/vô hiệu hoá được trình bày trực tiếp bằng nút (không thu vào menu kebab), nút dùng nền đỏ nhạt (`bg-red-50`) + viền đỏ (`border-red-200`) + chữ đỏ đậm (`text-red-700`, `font-semibold`) + icon khoá/trash đi kèm, hover làm đậm nền (`hover:bg-red-100`). Áp dụng cho các nút như "Vô hiệu hoá tài khoản Portal".

## 8. Quy trình nghiệm thu UI

- Các điểm 2–6 chỉ kiểm chứng đáng tin bằng mắt: agent làm FE tự kiểm ở nhiều bề rộng và nhiều trạng thái dữ liệu (có dữ liệu, rỗng, lỗi) trước khi báo cáo, và nêu rõ đã kiểm ở những bề rộng/trạng thái nào.
- Chủ dự án nghiệm thu UI trực tiếp; phản hồi của chủ dự án tại nghiệm thu là tín hiệu chính để sửa các vấn đề thị giác mà kiểm thử tự động không bắt được.

## 9. Trạng thái tải và skeleton (DEC-021, sửa thời điểm hiển thị bởi DEC-046, chủ dự án chốt 2026-12-23)

- Mọi vùng render dữ liệu từ API phải có skeleton khi tải lần đầu hoặc chuyển trang lạnh. Skeleton là **bản sao hình học** của nội dung thật (cùng khung thẻ / dòng, cùng chiều cao, cùng vị trí avatar và chip) để khi dữ liệu về, nội dung thay tại chỗ và layout không xê dịch.
- Số lượng skeleton **cố định theo thiết kế** (bằng pageSize của danh sách, hoặc đủ lấp màn hình đầu tiên) — không phụ thuộc vào số bản ghi response trả về.
- Thời điểm hiển thị (DEC-046): tải lần đầu/chuyển trang lạnh hiện skeleton đúng hình **ngay từ khung hình đầu tiên** (`useColdSkeleton`) — khoảng chờ trống thấp hơn nội dung thật khiến dữ liệu "nhảy ra" và đẩy các thành phần phía dưới, mắt thường vẫn nhận ra dù request dưới 200ms; skeleton cùng hình học không đẩy được layout dù dữ liệu về nhanh. Ngưỡng ~200ms + giữ tối thiểu ~350ms (`useDelayedSkeleton`) chỉ còn áp cho tải lại tại chỗ. KHÔNG giữ dữ liệu thật lại thêm sau khi dữ liệu đã về.
- Đổi filter, phân trang, tải lại tại chỗ: **giữ dữ liệu cũ hiển thị** kèm một chỉ dấu tải nhẹ — không thay toàn bộ bằng skeleton. Tab đã tải giữ nguyên trạng thái khi chuyển qua lại trong cùng trang (tab Phân tích kinh doanh) để quay lại thấy dữ liệu ngay.
- Chuyển trang có thanh tiến trình mảnh trên cùng và khung trang (`loading.tsx`) cùng hình học hiện ngay khi bấm; vùng cuộn chính về đầu trang khi đổi route (quay lại/tiến giữ vị trí), `scrollbar-gutter: stable` để thanh cuộn xuất hiện không xô nội dung ngang.
- Hiệu ứng shimmer / pulse của skeleton phải tắt theo `prefers-reduced-motion`.
- Trang chi tiết cũng phải có skeleton đúng hình khối dữ liệu chính của nó (DEC-022): section chứa table thì dùng skeleton dạng table đúng số cột và bề rộng cột, section chứa item có thanh tiến độ thì skeleton có thanh tiến độ — không dùng các thanh xám chung chung thay cho cấu trúc thật; quy tắc hiện ngay khi tải lạnh áp dụng như nhau.
- **Khung tĩnh hiện ngay (FIX-096)**: phần khung trang không phụ thuộc session/dữ liệu API — tiêu đề, mô tả, nhãn bộ lọc, nút quay lại, tiêu đề section — phải render chữ thật ngay từ khung hình đầu tiên; bản dịch có sẵn đồng bộ nên không được chờ sau cổng `isLoading || !session`. Skeleton chỉ thay đúng vùng dữ liệu và phần phụ thuộc quyền (nút tạo mới, tab được phép xem) tại đúng vị trí/cùng hình học, hoặc ẩn có chủ đích mà không gây nhảy layout. Cấm skeleton toàn trang / chữ "đang tải" giữa màn hình sau cổng session khiến tiêu đề và bộ lọc bị đẩy xuống khi dữ liệu về. Trang chi tiết mà tiêu đề là dữ liệu thì giữ skeleton chi tiết nhưng neo khung bằng nút quay lại tĩnh. Không lộ dữ liệu hay trạng thái quyền trước khi session về — khung tĩnh chỉ chứa chữ chung; giữ nguyên redirect đăng nhập khi không có session.

## 10. Vị trí hiển thị lỗi và trạng thái không có quyền (DEC-025, chủ dự án chốt 2026-11-26)

- Lỗi/cảnh báo của một thao tác hiển thị **ngay tại vị trí tương tác**: form nào báo lỗi trong form đó (modal thì trong modal, section thì đầu section), không gom về banner chung ở đầu trang. Người dùng không phải cuộn đi tìm cảnh báo.
- Lỗi validation của một trường hiển thị **ngay dưới đúng input có lỗi**, kèm viền đỏ và `aria-invalid`/`aria-describedby`, thông điệp nói rõ trường nào thiếu/sai gì và phải làm gì; gõ lại vào trường đó thì lỗi tự mất. Khi nhiều bản ghi cùng render form giống nhau (ví dụ nhiều yêu cầu phê duyệt chờ duyệt), state nhập liệu và lỗi phải **riêng theo từng bản ghi** — không dùng chung một state khiến chữ gõ ở bản ghi này hiện sang bản ghi khác và lỗi nằm ở đầu thẻ xa input. Lỗi không thuộc trường nào (đã phản hồi, lỗi mạng) hiện trong chính khối của bản ghi đó.
- **Không bao giờ hiển thị nguyên văn thông điệp validation mặc định của API**: mọi cảnh báo/lỗi cho người dùng phải là thông điệp rõ ràng, đã bản địa hoá. Nếu API trả `VALIDATION_FAILED`, ánh xạ sang thông điệp bản địa hoá (ưu tiên chi tiết theo trường nếu API trả về; không có thì dùng khoá fallback chung `Common.errors.validationFailed`). Chặn phía client khi có thể (ví dụ: 0 vai trò thì không gọi API).
- Banner đầu trang chỉ dành cho: lỗi tải dữ liệu lần đầu của cả trang, và hành động cấp trang (ví dụ xoá bản ghi từ nút ở header trang chi tiết).
- Khi API trả 403 `FORBIDDEN` lúc tải trang, hiển thị trạng thái toàn trang "không có quyền truy cập" bằng ngôn ngữ giao diện đang chọn (component dùng chung `Forbidden`, khóa `Common.forbidden`) — không hiển thị nguyên văn message của API (message API đi theo locale của tài khoản, có thể khác ngôn ngữ giao diện).
- Mọi chuỗi hiển thị cho người dùng (kể cả hộp thoại confirm) đều qua khóa i18n EN + VI; không để chuỗi hardcode trong JSX.

## 11. Nút bấm và icon (chủ dự án chốt 2026-11-27)

- Nút chính và nút hành động (Tạo, Lưu, Sửa, Xoá cấp trang, Thêm, Gửi, Tải lên, Duyệt, ...) luôn có **icon dẫn đầu** (leading icon) lấy từ bộ icon dùng chung `components/shell/Icon.tsx`; thiếu icon thì thêm vào bộ dùng chung theo cùng phong cách SVG, không vẽ icon riêng từng chỗ. Nút gửi bình luận/tin nhắn dùng icon **send**.
- Miễn trừ: tab, nút phân trang, mục trong menu, và các dòng/card bấm toàn bộ để mở chi tiết — các control điều hướng này không cần icon. Nút phụ Huỷ/Đóng trong form và modal được để chữ trơn.
- Icon đi kèm nhãn chữ, không thay thế nhãn (trừ các nút icon-only đã có quy ước riêng như kebab, chuông thông báo, nút trước/sau của phân trang), và không làm nút thay đổi kích thước giữa các trạng thái.

- **Chiều rộng nút trong card/form (chủ dự án chốt 2026-12-11, FIX-086):** trên **desktop** nút trong card/form rộng **vừa nội dung** (padding quanh nhãn), căn trái, **không** kéo full width theo chiều ngang card; **mobile** nút full width, nhãn căn giữa. Mẫu class chuẩn: `w-full justify-center sm:w-auto` (breakpoint theo lưới của form, ví dụ `lg:w-auto` khi form chỉ tách cột ở `lg`).
- **Cảnh báo kéo giãn ngầm:** `sm:w-auto` một mình **chưa đủ** khi nút là con trực tiếp của `flex flex-col` (mặc định `align-items: stretch` vẫn kéo nút full width trên desktop) — phải thêm `sm:self-start`; khi cha là `grid` phải thêm `sm:justify-self-start` (hoặc `lg:justify-self-start` theo breakpoint của lưới). Đây là nguyên nhân ba nút Lưu ở Cài đặt workspace và Đổi mật khẩu ở Platform/Portal từng full width trên desktop dù code trông như đã sửa (FIX-086). Cách khác tương đương: `sm:w-fit` — chiều rộng cố định theo nội dung tự thắng stretch ở cả hai loại cha.
- **Ngoại lệ giữ full width:** nút chính trong card auth hẹp (đăng nhập, quên/đặt lại mật khẩu, chấp nhận lời mời — card khoảng 400px), hàng menu/dòng danh sách lựa chọn, tab, trigger Select và dropzone tải file — full width ở các control này là đúng bản chất, không thuộc luật trên.

## 12. Nội dung do người dùng tạo (chủ dự án chốt 2026-11-27)

- Mọi nội dung do người dùng tạo — bình luận, file tải lên, yêu cầu và phản hồi phê duyệt, dòng lịch sử — luôn hiển thị kèm **tên và avatar** của người thực hiện (avatar ký tự đầu + màu theo người dùng như quy ước avatar hiện có). API đã trả các field này (`author`, `uploaded_by`, `responded_by`, `actor`/`author` của history); thiếu tên/avatar trên màn hình là lỗi hiển thị của FE.
- Luồng trao đổi hai phía (agency ↔ khách): hai phía dùng **hai tông nền mềm khác nhau** để phân biệt; khối nội dung dùng nền mềm thay cho viền lồng nhau (theo nguyên tắc một cấp viền ở §3).
- Phản hồi phê duyệt hiển thị thành **khối riêng** tách khỏi phần yêu cầu: avatar + tên người phản hồi, thời gian phản hồi, nội dung phản hồi, kèm icon Reply ở đầu khối.
- Tải file dùng vùng **dropzone** (viền dashed, có trạng thái khi kéo file qua, click để chọn file, hiện tên file đã chọn trước khi tải lên); mỗi dòng file có **icon theo định dạng** (ảnh / tài liệu / bảng tính / file nén / file chung).

## 13. Mô tả cho section (chủ dự án chốt 2026-11-27)

- Section mà mục đích chưa rõ ngay từ tiêu đề thì có thêm **một dòng mô tả nhỏ chữ xám** (text-sm, màu muted) ngay dưới tiêu đề, qua khóa i18n như mọi chuỗi hiển thị khác. Áp dụng đầu tiên cho section Cổng khách hàng trong trang chi tiết dự án.

## 14. Đối xứng thao tác giữa danh sách và trang chi tiết (chủ dự án chốt 2026-11-27)

- Mọi thao tác có trên một card dữ liệu hoặc một dòng dữ liệu trong bảng (nút bấm, mục trong menu kebab, nút bật/tắt trạng thái...) thì cũng phải có bên trong trang chi tiết của chính bản ghi đó, và ngược lại: thao tác có ở trang chi tiết thì cũng phải có ở row/card khi hợp lý. Người dùng không bao giờ rơi vào cảnh "ở ngoài có, vào trong mất" hoặc ngược lại.
- Ngoại lệ chỉ khi bất khả thi, hoặc khi thao tác thuộc bản chất của danh sách (ví dụ chọn hàng loạt bằng checkbox) — ngoại lệ phải là chủ đích rõ ràng, không phải mặc định.
- Ở trang chi tiết, các thao tác của bản ghi hiển thị thành **nút đầy đủ** (icon + nhãn) chứ không giấu trong dropdown; dropdown/kebab chỉ dùng trên row/card dữ liệu, nơi diện tích hạn chế.

## 15. Nút quay lại (chủ dự án chốt 2026-11-27)

- Nút Back trong các trang chi tiết chỉ là **nút dạng chữ** (text button): icon chevron-left + nhãn, không viền, không nền hộp, hover đổi màu chữ. Áp dụng toàn hệ thống cho mọi màn hình chi tiết.


## 16. Khoảng cách (spacing scale) (FIX-078 v1 → FIX-079 v2, chủ dự án chốt 2026-12-02 sau nghiệm thu PR #175)

- Thang bám Tailwind, đơn vị 4/8, KHÔNG số lẻ tự chế (không `m-[13px]`, `gap-[7px]`, số không nằm trên lưới 4px, giá trị ngoài thang Tailwind...). Dùng đúng nấc quy định ở §16; trường hợp khác chọn nấc Tailwind gần nhất trên lưới 4/8.
- **v2, chủ dự án chốt 2026-12-02 sau nghiệm thu PR #175** — tách bạch gutter ngang khỏi nhịp dọc (không còn một số cho mọi chiều):
  - **Nhịp dọc giữa các section** (các khối chính xếp chồng; khoảng cách giữa các card xếp chồng): desktop **24px** (`gap-6` / `space-y-6` / `mb-6`), mobile **16px** (`gap-4` / `space-y-4` / `mb-4`).
  - **Gutter ngang giữa các card kề nhau** (tách riêng khỏi chiều dọc; KHÁC và nhỏ hơn nhịp dọc): desktop **16px** (`gap-4`), mobile **12px** (`gap-3`).
  - **Padding trong card**: desktop **24px** (`p-6`), mobile **16px** (`p-4`).
  - **Cụm đầu trang chi tiết**: header → nút Back **16px** (`mb-4`); nút Back → khối tiêu đề **12px** (`mb-3`); trong khối tiêu đề (tiêu đề → mô tả → hàng meta) **4–8px** (`gap-1`–`gap-2` / `mt-1` / `mt-2`); nút Back giữ quy ước §15.
  - **Khoảng cách giữa các hàng/dòng trong một card**: **12px** (`gap-3`; dòng phẳng chia `divide-y` giữ `py` đều).
- **Phạm vi đợt FIX-079:** áp dụng thang v2 trên các trang Portal đã chạm đợt UI 2 — Tổng quan (`portal/page.tsx`), chi tiết dự án Portal (`portal/projects/[projectId]/page.tsx`, gồm cụm header → Back → tiêu đề + hàng thẻ thống kê + skeleton), danh sách + chi tiết hoá đơn Portal (`portal/invoices/page.tsx`, `portal/invoices/[id]/page.tsx`, gồm cụm Back → tiêu đề + skeleton). **Không có nghĩa là đã áp dụng toàn hệ thống**: bề mặt nội bộ + Platform Console và các trang Portal khác vẫn theo đợt riêng; FIX-079 chỉ thang khoảng cách, không phủ hết. Đợt FIX-078 trước đó chỉ là v1, được thay thế bằng v2 này.
- §16 chỉ quy định khoảng cách; **không đổi màu, viền, typography, nội dung**, không đụng `PortalHeader`, không phá các quy ước hiện có, nhất là:
  - §2: trên mobile, nút full-width phải căn giữa nhãn (`text-center`/`justify-center`); tự kiểm ít nhất 3 bề rộng.
  - §9: skeleton là bản sao hình học của nội dung thật (cùng khung/độ cao/vị trí avatar/chip), số skeleton cố định, chỉ hiện sau ~200ms, giữ tối thiểu ~300–400ms, `prefers-reduced-motion`, trang chi tiết cũng có skeleton đúng hình khối; skeleton khớp khoảng cách mới.
  - §11: nút chính + nút hành động luôn **icon dẫn đầu** từ bộ dùng chung `components/shell/Icon.tsx`, không thay nhãn (trừ icon-only đã quy ước), không đổi kích thước giữa trạng thái; **nút gửi bình luận/tin nhắn dùng icon send**; miễn trừ tab, phân trang, menu, dòng/card bấm toàn bộ, nút Huỷ/Đóng trong form/modal.
  - §12: nội dung người dùng tạo luôn kèm **tên + avatar** người thực hiện; luồng trao đổi hai phía dùng hai tông nền mềm khác nhau, khối nền mềm thay viền lồng; **phản hồi phê duyệt là khối riêng** (avatar + tên + thời gian + nội dung + icon Reply); dropzone viền dashed + trạng thái kéo + click chọn + hiện tên file + icon theo định dạng; **một khối dữ liệu = một cấp viền** (§3).
  - §15: nút **Back dạng chữ** — icon chevron-left + nhãn, không viền, không nền hộp, hover đổi màu chữ.

## 17. Ngôn ngữ thiết kế Workspace (DEC-038, chủ dự án chốt 2026-12-07)

Chuẩn trình bày cho toàn bộ bề mặt Workspace (staff), thay phần trình bày của khung Classic Sidebar tại §1; các quy ước hành vi ở các mục khác (§2–§16) giữ nguyên. Platform Console theo cùng ngôn ngữ; Portal đồng bộ theo mục này từ FE-052 (xem §19), riêng màu thương hiệu theo agency (hoá đơn cũng theo brand từ FE-053).

- **Tông nền sáng, thoáng:** nền app slate-50 `#F8FAFC`; card và panel nền trắng `#FFFFFF`; chữ chính slate-900 `#0F172A`, chữ phụ slate-500 `#64748B`. Màu thương hiệu giữ nguyên: primary `#7B61FF`; chữ/link cần độ tương phản dùng primary-text (hsl 250 84% 60%, xấp xỉ `#6346E8`).
- **Nguyên tắc không đường viền:** card/section phân tách bằng **nền + bóng đổ mềm + khoảng cách**, không dùng border bao quanh card hay section (mở rộng §3/DEC-022: từ "một cấp viền mỗi khối dữ liệu" hướng tới **0 cấp viền cho card**). Đường kẻ chỉ còn ở nơi chức năng bắt buộc: ô input, và hairline rất nhạt (slate-100/200) chia hàng bên trong bảng/danh sách hoặc tại điểm giao khung khi thật cần. Cấm quay lại kiểu card trắng viền xám + section lồng thêm viền.
- **Thang bóng đổ mềm (token trong `globals.css`):** `shadow-soft-sm` cho phần tử nổi nhẹ (chip lớn, nút nổi), `shadow-soft` cho card thường, `shadow-soft-lg` cho popover/dropdown/panel nổi. Bóng luôn mềm, nhiều tầng, tông slate, cường độ thấp — không dùng bóng đen cứng một lớp.
- **Bo góc:** card/panel **16px** (`rounded-2xl` / `rounded-card`); nút, input, select và control nhỏ **8px** (theo `--radius`); chip/pill bo tròn hoàn toàn.
- **Ô nhập liệu:** mọi ô input (text/email/number/date/search...), textarea và trigger của select dùng chung có **nền trắng** (`bg-white`) trên mọi bề mặt, **không bóng đổ** và chỉ một **viền hairline nhẹ** (`border-border`/`border-input`, tông ≈ slate-200) — ô nhập phải "lặng" như hairline chia hàng của bảng, không nổi khối riêng. Không dùng nền tông xám (`bg-background`, `bg-muted`, `bg-slate-*`, `bg-secondary`) cho ô nhập thường. **Ngoại lệ:** ô **chỉ đọc cố định** (không bao giờ sửa tại chỗ — ví dụ slug workspace ở Settings, email tài khoản ở Profile) được dùng nền xám nhạt (`bg-muted`) để báo hiệu trạng thái; trạng thái disabled tạm thời của ô thường chỉ khác ở opacity/chữ mờ, nền vẫn trắng. Bo góc và vòng focus violet giữ theo chuẩn control ở trên.
- **Typography:** tiêu đề trang **20px semibold**; tiêu đề section 16px semibold; số liệu chính trên Dashboard **28px semibold**; mô tả nhỏ dưới tiêu đề theo §13; nhãn nhóm điều hướng 11px uppercase tracking-wide màu chữ phụ.
- **Tên trong bảng/danh sách:** tên người, khách hàng, dự án, nhóm trong ô bảng và thẻ danh sách dùng **font-medium**, không semibold/bold — nhất quán toàn hệ thống (tiêu đề trang/mục giữ semibold theo dòng trên). Danh sách có trạng thái cần xử lý xếp **mục chờ xử lý trước** (chờ xác nhận/chờ duyệt), mục đã huỷ/từ chối cuối, trong cùng nhóm theo ngày mới nhất (nghỉ, ngày lễ, phê duyệt).
- **Khung sidebar:** nền trắng, cao bằng toàn màn hình (full-height, nội dung nav cuộn bên trong); các mục điều hướng chia **nhóm có nhãn** (Tổng quan / Quản lý / Tài chính — bám đúng mục hiện có, không tự thêm/bớt mục); mục đang chọn là **pill nền violet nhạt `#EFEAFF` + chữ violet đậm**, mục thường chữ slate, hover nền violet nhạt hơn; **thẻ user ở chân sidebar** (avatar initials + tên + email, bấm mở menu user hiện có).
- **Khung topbar:** nền trắng; tại mép trái phía giáp sidebar có **một vạch xám dọc mờ** (1px, slate, độ mờ khoảng 50%, cao khoảng 32px) để thấy rõ phân cách sidebar–nội dung; topbar không dùng đường kẻ ngang đậm.
- **Thẻ số liệu Dashboard (kiểu Salesly):** card trắng không viền + `shadow-soft`; icon nằm trong vòng tròn nền tint mềm theo ngữ nghĩa; số liệu 28px semibold; chip delta phần trăm (xanh lá khi tăng tích cực, đỏ khi xấu) và một dòng phụ so sánh ("so với tháng trước") kèm mũi tên — số liệu không đứng trơ một mình.
- **Trang đăng nhập:** bố cục **chia đôi** — một phía khối trình bày thương hiệu/sản phẩm (tông sáng của Workspace, có thể kèm thẻ mô phỏng số liệu), một phía form đăng nhập; nền trang đăng nhập tách thành lớp riêng để sau này gắn hiệu ứng động mà không sửa bố cục (hiệu ứng động chưa thuộc chuẩn này).
- **Chip/badge trạng thái:** chỉ gồm **nền tint mềm + chữ màu** theo ngữ nghĩa (`lib/status-colors.ts`), **không border** — áp cho chip trạng thái, chip ưu tiên và cả chip dựng tại trang.
- **Chiều rộng vùng nội dung:** khung nội dung **full-width** — AppShell không giới hạn `max-w` và không căn giữa; padding ngang tăng dần theo bề rộng màn hình (tới `2xl:px-12`). Trang danh sách/bảng/dashboard/reports giãn hết chiều rộng; trang form/chi tiết hẹp (Settings, Profile, form tạo/sửa) giữ cột nội dung tối đa vừa đọc nhưng **căn trái** trong khung, không căn giữa.
- Mọi màn hình Workspace mới (kể cả Phase 3) đi theo mục này; khi một trang cũ chưa kịp chuyển đổi mà phải chạm vào, ưu tiên đưa phần đã chạm về chuẩn §17 trong cùng đợt việc.

## 18. Favicon theo bề mặt (FIX-067, chủ dự án chốt 2026-12-09)

Mỗi bề mặt có favicon riêng, cùng một dấu hiệu logo (ô vuông bo góc + nét chữ B trắng, họ file `logo-*.svg` trong `public/`) trên nền màu đặc của bề mặt:

- **Workspace (staff):** violet `#7B61FF` — `public/favicon-violet.svg`. Đây cũng là favicon mặc định ở layout gốc: các trang auth staff và trang không thuộc bề mặt nào (root redirect, not-found) dùng màu này.
- **Portal:** emerald `#0E7C66` (màu brand mặc định của Portal) — `public/favicon-emerald.svg`.
- **Platform Console (quản trị nền tảng):** đỏ sẫm `#991B1B` — `public/favicon-red.svg`.

Cơ chế: metadata `icons` khai báo theo layout của từng bề mặt (layout con override layout gốc). Đổi màu favicon một bề mặt phải sửa đúng file SVG của bề mặt đó và cập nhật mục này; không dùng chung một file cho hai bề mặt.

## 19. Đồng bộ giao diện Portal (FE-052, chủ dự án chốt 2026-12-14)

- **Card Portal dùng chung ngôn ngữ §17:** nền trắng, không viền, bo góc 16px, bóng mềm nhiều tầng, nền trang slate-50; header phân tách bằng bóng mềm, không kẻ ngang. Card "Chờ bạn duyệt" không viền — chỉ nền cam nhạt `#FFFAEB` để nhận biết. Viền chỉ còn ở nơi chức năng bắt buộc (ô nhập, dropzone nét đứt, nút nguy hiểm mềm, hairline chia hàng).
- **Màu theo agency:** mọi phần giao diện mang màu thương hiệu dùng `--brand` / `--brand-hover` / `--brand-tint` của agency đang xem (mặc định `#0E7C66` khi chưa đặt màu), **kể cả phần hoá đơn** (chủ dự án bỏ ngoại lệ emerald ở FE-053 để không lạc quẻ với màu thương hiệu). Màu ngữ nghĩa (trạng thái cam/xanh dương/xanh lá, nguy hiểm đỏ) giữ nguyên ngữ nghĩa.
- **Chốt chặn tương phản brand trắng (FE-044, làm ở FE-053):** hai biến suy ra trong `lib/portal-auth/brand.ts` — `--brand-on` là màu chữ trên nền brand (trắng, tự chuyển slate-900 khi brand quá sáng) và `--brand-ink` là brand làm tối dần tới khi đọc được trên nền trắng (tương phản ≥ 4.5) cho chữ/icon/viền/vòng focus. Mọi chữ trên nền `--brand` dùng `--brand-on`, mọi brand làm màu chữ dùng `--brand-ink`; không hardcode `text-white`/`text-[var(--brand)]` trên Portal. Brand trắng/gần trắng/vàng vẫn hiển thị rõ.
- **Header:** chuyển ngôn ngữ theo phong cách Workspace — nút cờ tròn bật/tắt VI/EN, **kích thước bằng avatar (40px)**; drawer mobile giữ hàng chọn ngôn ngữ. Avatar có **viền nhẹ màu agency** (`--brand-ink` mờ); dropdown avatar hiển thị avatar cạnh tên + email, chưa có ảnh thì avatar chữ cái đầu kèm viền. Khối logo + tên agency có thêm dòng chữ nhỏ xám "Agency phụ trách" dưới tên. Bố cục Portal giữ nguyên khi đồng bộ phong cách.
- **Ảnh hồ sơ:** cả ba hệ thống — Portal (trang Tài khoản), Workspace (trang Hồ sơ) và Platform Console (trang Tài khoản) — tải/đổi/xoá ảnh hồ sơ; header/sidebar/menu hiển thị ảnh kèm viền nhẹ màu bề mặt, chưa có ảnh thì avatar chữ cái đầu như trước.

## 20. Bố cục trang chi tiết theo vùng câu hỏi (DEC-047, đã chốt 2026-12-24)

- **Xếp theo câu hỏi người dùng, một khái niệm một nhà:** trang chi tiết dài chia thành các vùng theo nhóm câu hỏi (Chi tiết dự án: Tổng quan / Công việc / Giờ & phạm vi / Khách hàng / Tài chính), thứ tự vùng cố định. Khối mới phải thuộc một vùng có sẵn; chỉ thêm vùng khi có nhóm câu hỏi thật sự mới. Số tóm tắt ở dải sức khỏe đầu trang, chi tiết ở vùng của nó; một con số không xuất hiện ở hai vùng (ngân sách chỉ ở Tài chính, không ở Tổng quan).
- **Quyền quyết định vùng tồn tại:** vùng vai trò không được xem thì không render và không có mặt trong thanh neo; thứ tự tương đối của các vùng còn lại giữ nguyên để bố cục không nhảy giữa các vai trò. Tiêu đề thẻ phải đúng nội dung vai trò thấy (vùng giờ không mang tiêu đề "Lợi nhuận" với vai trò không xem tiền). Cổng tiền cắt ở máy chủ, giao diện không tự suy diễn.
- **Thanh neo dính + dải sức khỏe:** dưới tiêu đề là dải chỉ số sức khỏe theo vai trò (bấm cuộn tới vùng chi tiết), rồi thanh neo dính dưới header liệt kê đúng các vùng được thấy, tô vùng đang xem, mobile cuộn ngang. Trang vẫn một cột cuộn, không chuyển thành tab. Mục phụ ít dùng (gán nhóm, dòng thời gian) thu gọn trong vùng của nó.

## 21. Classification queue, scope changes, Portal confirmation (Khoi B, DEC-048)

- The Workspace approval list leads with the classification queue: sent-back rows without a classification first, then classified sent-back rows, overdue pending, pending, approved. The summary carries a Chưa phân loại / Unclassified filter pill (Workspace only; the Portal never shows it). Each sent-back item shows its reason chips (primary in the internal accent `#7B61FF`, secondary muted) or an unclassified chip with the queue hint, the classify/revise form (multiple reasons, exactly one primary, per-reason note, mandatory note for `other`, mandatory change reason when revising) and append-only classification history. Errors land on the exact input.
- Project detail carries the scope-change record list in the Client zone (actionable first: waiting on client, drafts, agreed, closed last), the hours reconciliation in Hours & scope (original / agreed / proposed / reconciled / current, drift warning when they disagree) and the budget reconciliation inside Finance behind the money gate. Agreement kind is always labelled (Portal / off-Portal / internal). New content cards carry no shadow and no nested bordered cards; list names are `font-medium`; static headings render immediately and skeletons cover data only; mobile forms stack full-width with centred buttons.
- The Portal project page gains a Scope changes tab (badge = proposals awaiting decision, email deep link `?tab=scope-changes`) in the Portal brand colour. Confirm/reject state is per record; rejecting without a note errors at that record's textarea; an already-responded race reads inside that record's block.
- BI-3 shows revision rounds by primary reason with attached counts and the unclassified share, each row drilling into the matching rounds; denominators are stated in the block note.
