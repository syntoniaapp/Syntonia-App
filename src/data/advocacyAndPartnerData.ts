import {
  AdvocacyComplaint,
  AppNotification,
  ConversationThread,
  PartnerEnquiry,
  PartnerMaintenanceItem,
  PartnerRentalRecord,
  UserProfileData,
} from '../types/syntonia';

export const DEMO_COMPLAINTS: AdvocacyComplaint[] = [
  {
    id: 'cmp-1',
    referenceId: 'ADV-2026-0419',
    category: 'Water Supply Problems',
    propertyReference: 'SYN-LAG-1042 · Lekki Phase 1',
    description:
      'Borehole pump pressure has dropped significantly on the upper floor over the last 4 days despite water service levy being current.',
    dateOccurred: '2026-11-30',
    submittedAt: '2026-12-01',
    status: 'In Progress',
    assignedOfficer: 'Adebisi Cole (Advocacy Desk)',
    estimatedResponse: 'Next update within 24 business hours',
    actionsLog: [
      { date: 'Dec 01, 2026', note: 'Complaint logged and acknowledged automatically.' },
      { date: 'Dec 02, 2026', note: 'Advocacy officer contacted direct estate caretaker.' },
      { date: 'Dec 03, 2026', note: 'Plumbing technician scheduled for booster pump check.' },
    ],
  },
  {
    id: 'cmp-2',
    referenceId: 'ADV-2026-0382',
    category: 'Electricity Problems',
    propertyReference: 'SYN-LAG-1089 · Yaba',
    description:
      'Previous meter token arrears discovered during move-in verification; requested caretaker clearance before initial recharge.',
    dateOccurred: '2026-11-18',
    submittedAt: '2026-11-19',
    status: 'Resolved',
    assignedOfficer: 'Samuel Ogundipe (Advocacy Desk)',
    estimatedResponse: 'Case closed after tenant confirmation',
    actionsLog: [
      { date: 'Nov 19, 2026', note: 'Case placed Under Review with supporting meter slip.' },
      { date: 'Nov 21, 2026', note: 'Landlord confirmed and cleared pre-tenancy balance.' },
      { date: 'Nov 22, 2026', note: 'Tenant confirmed clean prepaid meter reset. Marked Resolved.' },
    ],
  },
];

export const DEMO_PARTNER_RENTALS: PartnerRentalRecord[] = [
  {
    id: 'rec-1',
    tenantName: 'Olumide Martins',
    propertyRef: 'SYN-LAG-1042',
    propertyTitle: 'Sunlit 2-Bedroom Serviced Flat (Unit B)',
    amountNaira: 4800000,
    dueDate: 'Nov 15, 2026',
    status: 'Settled via Syntonía',
    receiptNo: 'RCP-SYN-8841',
  },
  {
    id: 'rec-2',
    tenantName: 'Halima Yusuf',
    propertyRef: 'SYN-ABJ-2014',
    propertyTitle: 'Executive 2-Bed Shortlet (4-Night Stay)',
    amountNaira: 460000,
    dueDate: 'Dec 02, 2026',
    status: 'Settled via Syntonía',
    receiptNo: 'RCP-SYN-8910',
  },
  {
    id: 'rec-3',
    tenantName: 'Nnamdi Okafor',
    propertyRef: 'SYN-LAG-3021',
    propertyTitle: 'Corporate Office Suite (Annual Renewal)',
    amountNaira: 12500000,
    dueDate: 'Dec 18, 2026',
    status: 'Awaiting Remittance',
    receiptNo: 'INV-SYN-9004',
  },
];

export const DEMO_PARTNER_ENQUIRIES: PartnerEnquiry[] = [
  {
    id: 'enq-1',
    propertyRef: 'SYN-LAG-1042',
    propertyTitle: 'Sunlit 2-Bedroom Serviced Flat off Admiralty Way',
    prospectName: 'Seyi Adebowale',
    channel: 'Syntonía WhatsApp Desk',
    status: 'Inspection Scheduled',
    receivedAt: 'Today, 10:15 AM',
  },
  {
    id: 'enq-2',
    propertyRef: 'SYN-ABJ-2014',
    propertyTitle: 'Executive 2-Bed Serviced Shortlet in Wuse II',
    prospectName: 'Dr. Musa Danjuma',
    channel: 'Syntonía WhatsApp Desk',
    status: 'Availability Confirmed',
    receivedAt: 'Yesterday, 4:40 PM',
  },
];

export const DEMO_PARTNER_MAINTENANCE: PartnerMaintenanceItem[] = [
  {
    id: 'mnt-1',
    propertyRef: 'SYN-LAG-1042',
    propertyTitle: 'Sunlit 2-Bedroom Serviced Flat (Unit B)',
    issue: 'Upper-floor water booster pump pressure drop',
    reportedBy: 'Syntonía Advocacy (ADV-2026-0419)',
    priority: 'Urgent',
    status: 'Technician Assigned',
  },
  {
    id: 'mnt-2',
    propertyRef: 'SYN-ABJ-2014',
    propertyTitle: 'Executive 2-Bed Serviced Shortlet in Wuse II',
    issue: 'Quarterly AC filter servicing before holiday check-ins',
    reportedBy: 'Routine Preventive Schedule',
    priority: 'Standard',
    status: 'Open',
  },
];

export const DEMO_CONVERSATIONS: ConversationThread[] = [
  {
    id: 'chat-1',
    participantName: 'Tunde Adebayo',
    participantHandle: '@tunde_dev',
    participantInitials: 'TA',
    contextLabel: 'Roommate Match · Yaba 2-Bed',
    unreadCount: 2,
    lastTimestamp: '11:20 AM',
    messages: [
      {
        id: 'm-1',
        sender: 'them',
        text: 'Hi! Saw your interest in the second en-suite room in Yaba. Are you free for a quick inspection this Saturday morning?',
        timestamp: '11:18 AM',
      },
      {
        id: 'm-2',
        sender: 'them',
        text: 'The prepaid meter and borehole setup are already running smoothly.',
        timestamp: '11:20 AM',
      },
    ],
  },
  {
    id: 'chat-2',
    participantName: 'Amaka Nwosu',
    participantHandle: '@amaka_n',
    participantInitials: 'AN',
    contextLabel: 'Roommate Discovery · Lekki / Ikate',
    unreadCount: 0,
    lastTimestamp: 'Yesterday',
    messages: [
      {
        id: 'm-3',
        sender: 'me',
        text: 'Hello Amaka, are you still looking to team up for a 2-bed in Ikate before January?',
        timestamp: 'Yesterday, 3:10 PM',
      },
      {
        id: 'm-4',
        sender: 'them',
        text: 'Yes! I shortlisted two verified listings on Syntonía already. Let us compare service charges.',
        timestamp: 'Yesterday, 4:05 PM',
      },
    ],
  },
  {
    id: 'chat-3',
    participantName: 'Syntonía Advocacy Desk',
    participantHandle: '@syntonia_care',
    participantInitials: 'SA',
    contextLabel: 'Case Ref: ADV-2026-0419',
    unreadCount: 1,
    lastTimestamp: 'Dec 03',
    messages: [
      {
        id: 'm-5',
        sender: 'them',
        text: 'Hello, we spoke with the estate caretaker regarding ADV-2026-0419. A plumbing technician is scheduled for tomorrow morning.',
        timestamp: 'Dec 03, 2:45 PM',
      },
    ],
  },
];

export const DEMO_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    type: 'complaint',
    title: 'Advocacy case ADV-2026-0419 updated',
    description: 'Status moved to In Progress · Technician scheduled for booster pump check.',
    timestamp: '18m ago',
    isRead: false,
    linkTo: '/advocacy',
  },
  {
    id: 'notif-2',
    type: 'roommate',
    title: 'New roommate message from Tunde Adebayo',
    description: 'Asked about Saturday morning inspection in Yaba.',
    timestamp: '1h ago',
    isRead: false,
    linkTo: '/messages',
  },
  {
    id: 'notif-3',
    type: 'like',
    title: 'Chidinma Okafor & 14 others liked your reply',
    description: 'In #LagosRenting · Prepaid meter inspection checklist.',
    timestamp: '3h ago',
    isRead: false,
    linkTo: '/community',
  },
  {
    id: 'notif-4',
    type: 'property',
    title: 'Price & availability confirmed for SYN-LAG-1042',
    description: 'Saved Lekki Phase 1 apartment remains Available.',
    timestamp: '1d ago',
    isRead: true,
    linkTo: '/properties/prop-lekki-2bed',
  },
  {
    id: 'notif-5',
    type: 'follower',
    title: 'Ngozi Eze (@ngozi_builds) followed you',
    description: 'View profile or follow back in Community.',
    timestamp: '2d ago',
    isRead: true,
    linkTo: '/community',
  },
];

export const INITIAL_DEMO_USER: UserProfileData = {
  fullName: 'Adaeze Chukwu',
  username: 'adaeze_c',
  email: 'adaeze.chukwu@example.ng',
  bio: 'Product analyst in Lagos. Sharing tech career openings, student housing tips, and verified apartment checklists.',
  state: 'Lagos',
  city: 'Yaba',
  joinedDate: 'October 2026',
  pulseScore: 1185,
  followersCount: 248,
  followingCount: 164,
  roommateSearchActive: true,
  showLikedPostsPublicly: true,
  promoCodeUsed: 'NONE',
};
