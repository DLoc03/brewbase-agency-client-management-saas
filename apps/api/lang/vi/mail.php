<?php

/**
 * Chuỗi email thông báo (docs/WORKFLOW_CONTRACT.md mục 7), khóa theo
 * loại thông báo. Chỉ nhóm email ở mục 5 (task.assigned,
 * invoice.status_changed -> paid) mới được render; tham số thay thế
 * là payload `data` của thông báo.
 */
return [
    'approval_reminder' => [
        'greeting' => 'Chào :name,',
        'action' => 'Xem và duyệt trên Cổng khách hàng',
        'signoff' => 'trên Brewbase',
        'due' => [
            'subject' => 'Sắp tới hạn duyệt: :title',
            'body' => ':agency đang chờ bạn duyệt ":title" trong dự án :project. Hạn duyệt là :due_date — bạn xem và phản hồi trên Cổng khách hàng giúp nhé.',
        ],
        'overdue' => [
            'subject' => 'Đã quá hạn duyệt: :title',
            'body' => 'Yêu cầu duyệt ":title" trong dự án :project đã quá hạn từ :due_date và vẫn đang chờ quyết định của bạn. Bạn xem và phản hồi trên Cổng khách hàng để :agency tiếp tục công việc nhé.',
        ],
    ],
    'scope_change_request' => [
        'greeting' => 'Chào :name,',
        'subject' => 'Thay đổi phạm vi cần xác nhận: :title',
        'body' => ':agency đang đề nghị bạn xác nhận một thay đổi phạm vi, ":title", trong dự án :project. Bạn xem chi tiết và xác nhận hoặc từ chối trên Cổng khách hàng giúp nhé.',
        'action' => 'Xem trên Cổng khách hàng',
        'signoff' => 'trên Brewbase',
    ],
    'file_comment' => [
        'greeting' => 'Chào :name,',
        'subject' => 'Bình luận mới trên :file',
        'body' => ':actor đã bình luận trên phiên bản v:version của ":file" trong dự án :project:',
        'action' => 'Xem trên Cổng khách hàng',
        'signoff' => 'trên Brewbase',
    ],
    'notifications' => [
        'task' => [
            'assigned' => [
                'subject' => 'Bạn được giao một công việc: :task_title',
                'body' => ':actor_name đã giao cho bạn công việc ":task_title". Mở Brewbase để xem và bắt đầu làm.',
            ],
        ],
        'invoice' => [
            'status_changed' => [
                'subject' => 'Hoá đơn :invoice_number hiện đã :to_status',
                'body' => 'Hoá đơn :invoice_number đã đổi trạng thái từ :from_status sang :to_status.',
            ],
        ],
    ],
];
