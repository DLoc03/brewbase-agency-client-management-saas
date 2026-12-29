<?php

/**
 * Notification email strings (docs/WORKFLOW_CONTRACT.md section 7),
 * keyed by notification type. Only the section 5 email subset
 * (task.assigned, invoice.status_changed -> paid) is ever rendered;
 * the replacement params are the notification's `data` payload.
 */
return [
    'approval_reminder' => [
        'greeting' => 'Hello :name,',
        'action' => 'Review in the Client Portal',
        'signoff' => 'on Brewbase',
        'due' => [
            'subject' => 'Approval due tomorrow: :title',
            'body' => ':agency is waiting for your approval of ":title" in project :project. The deadline is :due_date — please review it in the Client Portal.',
        ],
        'overdue' => [
            'subject' => 'Approval overdue: :title',
            'body' => 'The approval of ":title" in project :project was due on :due_date and is still waiting for your decision. Please review it in the Client Portal so :agency can continue.',
        ],
    ],
    'scope_change_request' => [
        'greeting' => 'Hello :name,',
        'subject' => 'Scope change to confirm: :title',
        'body' => ':agency is asking you to confirm a scope change, ":title", in project :project. Please review the details and confirm or decline in the Client Portal.',
        'action' => 'Review in the Client Portal',
        'signoff' => 'on Brewbase',
    ],
    'file_comment' => [
        'greeting' => 'Hello :name,',
        'subject' => 'New comment on :file',
        'body' => ':actor commented on version v:version of ":file" in project :project:',
        'action' => 'View in the Client Portal',
        'signoff' => 'on Brewbase',
    ],
    'notifications' => [
        'task' => [
            'assigned' => [
                'subject' => 'You were assigned a task: :task_title',
                'body' => ':actor_name assigned you the task ":task_title". Open Brewbase to view it and get started.',
            ],
        ],
        'invoice' => [
            'status_changed' => [
                'subject' => 'Invoice :invoice_number is now :to_status',
                'body' => 'Invoice :invoice_number changed status from :from_status to :to_status.',
            ],
        ],
    ],
];
