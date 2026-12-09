import { getDatabasePool } from '../connection.js';

export const REALISTIC_CUSTOMER_GROUPS = [
  {
    group_code: 'RETAIL',
    group_name: 'Retail Customer',
    description: 'Walk-in and regular retail garment customers',
    default_credit_limit: 0.0,
    default_credit_days: 0,
    is_active: true,
  },
  {
    group_code: 'WHOLESALE',
    group_name: 'Wholesale Customer',
    description: 'B2B wholesale textile dealers and bulk buyers',
    default_credit_limit: 50000.0,
    default_credit_days: 30,
    is_active: true,
  },
  {
    group_code: 'VIP',
    group_name: 'VIP Customer',
    description: 'Preferred loyal customers with priority credit terms',
    default_credit_limit: 25000.0,
    default_credit_days: 15,
    is_active: true,
  },
];

const LOCATION_CATALOG = [
  { city: 'Krishnagiri', district: 'Krishnagiri', state: 'Tamil Nadu', state_code: '33', postal_code: '635001' },
  { city: 'Hosur', district: 'Krishnagiri', state: 'Tamil Nadu', state_code: '33', postal_code: '635109' },
  { city: 'Salem', district: 'Salem', state: 'Tamil Nadu', state_code: '33', postal_code: '636001' },
  { city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', state_code: '33', postal_code: '641001' },
  { city: 'Erode', district: 'Erode', state: 'Tamil Nadu', state_code: '33', postal_code: '638001' },
  { city: 'Tiruppur', district: 'Tiruppur', state: 'Tamil Nadu', state_code: '33', postal_code: '641601' },
  { city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', state_code: '33', postal_code: '625001' },
  { city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', state_code: '33', postal_code: '600001' },
  { city: 'Vellore', district: 'Vellore', state: 'Tamil Nadu', state_code: '33', postal_code: '632001' },
  { city: 'Kanchipuram', district: 'Kanchipuram', state: 'Tamil Nadu', state_code: '33', postal_code: '631501' },
  { city: 'Dharmapuri', district: 'Dharmapuri', state: 'Tamil Nadu', state_code: '33', postal_code: '636701' },
  { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', state_code: '29', postal_code: '560001' },
];

const ADDITIONAL_CUSTOMER_SPECS = [
  // Wholesale Business Accounts (CUS-0005 .. CUS-0018)
  { first_name: 'Karthik', business_name: 'Kaveri Silk Emporium', group: 'WHOLESALE', gst: 'regular', pan: 'AAACK1105A', credit_limit: 75000, credit_days: 30, street: '19 Car Street', designation: 'Managing Partner' },
  { first_name: 'Meenakshi', business_name: 'Meenakshi Saree Kendra', group: 'WHOLESALE', gst: 'regular', pan: 'AABCM1106B', credit_limit: 60000, credit_days: 30, street: '82 East Masi Street', designation: 'Director' },
  { first_name: 'Murugan', business_name: 'Annapoorna Garments', group: 'WHOLESALE', gst: 'regular', pan: 'AAACA1107C', credit_limit: 50000, credit_days: 30, street: '14 Cross Cut Road', designation: 'Proprietor' },
  { first_name: 'Senthil', business_name: 'Kongu Handloom House', group: 'WHOLESALE', gst: 'regular', pan: 'AAACK1108D', credit_limit: 80000, credit_days: 45, street: '33 Avinashi Road', designation: 'Wholesale Head' },
  { first_name: 'Natarajan', business_name: 'Nataraja Textiles & Readymades', group: 'WHOLESALE', gst: 'regular', pan: 'AAACN1109E', credit_limit: 50000, credit_days: 30, street: '64 Netaji Road', designation: 'Partner' },
  { first_name: 'Subramanian', business_name: 'Kanchi Zari Palace', group: 'WHOLESALE', gst: 'regular', pan: 'AAACK1110F', credit_limit: 100000, credit_days: 45, street: '7 Gandhi Road', designation: 'Owner' },
  { first_name: 'Ramesh', business_name: 'Bharath Menswear Traders', group: 'WHOLESALE', gst: 'composition', pan: 'AAACB1111G', credit_limit: 40000, credit_days: 30, street: '115 Anna Salai', designation: 'Proprietor' },
  { first_name: 'Lakshmi', business_name: 'Vaigai Women Apparel Mart', group: 'WHOLESALE', gst: 'regular', pan: 'AAACV1112H', credit_limit: 55000, credit_days: 30, street: '51 Town Hall Road', designation: 'Buyer' },
  { first_name: 'Prakash', business_name: 'Hosur Fashion Distributors', group: 'WHOLESALE', gst: 'regular', pan: 'AAACH1113J', credit_limit: 90000, credit_days: 30, street: '29 Bagalur Main Road', designation: 'Managing Director' },
  { first_name: 'Aravind', business_name: 'Dharmapuri Vastra Bhandar', group: 'WHOLESALE', gst: 'regular', pan: 'AAACD1114K', credit_limit: 50000, credit_days: 30, street: '40 Salem Bypass Road', designation: 'Owner' },
  { first_name: 'Vignesh', business_name: 'Nalli Heritage Silks Traders', group: 'WHOLESALE', gst: 'regular', pan: 'AAACN1115L', credit_limit: 120000, credit_days: 45, street: '88 Usman Road', designation: 'Procurement Manager' },
  { first_name: 'Balaji', business_name: 'Tiruppur Cotton Mill Outlet', group: 'WHOLESALE', gst: 'regular', pan: 'AAACT1116M', credit_limit: 65000, credit_days: 30, street: '205 Kumaran Road', designation: 'Partner' },
  { first_name: 'Selvam', business_name: 'Vellore Fort Apparels', group: 'WHOLESALE', gst: 'composition', pan: 'AAACV1117N', credit_limit: 35000, credit_days: 15, street: '11 Katpadi Road', designation: 'Owner' },
  { first_name: 'Govind', business_name: 'Deccan Bridal Collections', group: 'WHOLESALE', gst: 'regular', pan: 'AAACD1118P', credit_limit: 75000, credit_days: 30, street: '302 Chickpet Main Road', designation: 'Director' },

  // VIP Individual & Boutique Accounts (CUS-0019 .. CUS-0030)
  { first_name: 'Anitha', last_name: 'Sundaram', group: 'VIP', gender: 'female', credit_limit: 25000, credit_days: 15, street: '45 Bharathiyar Street' },
  { first_name: 'Deepak', last_name: 'Raghavan', group: 'VIP', gender: 'male', credit_limit: 25000, credit_days: 15, street: '72 Race Course Road' },
  { first_name: 'Kavitha', last_name: 'Balasubramanian', group: 'VIP', gender: 'female', credit_limit: 30000, credit_days: 15, street: '18 Adyar Avenue' },
  { first_name: 'Sathish', last_name: 'Narayanan', group: 'VIP', gender: 'male', credit_limit: 25000, credit_days: 15, street: '94 Fairlands Extension' },
  { first_name: 'Divya', last_name: 'Krishnamurthy', group: 'VIP', gender: 'female', credit_limit: 35000, credit_days: 20, street: '61 Indiranagar 100ft Rd' },
  { first_name: 'Manoj', last_name: 'Venkatesh', group: 'VIP', gender: 'male', credit_limit: 25000, credit_days: 15, street: '33 Shanthi Nagar' },
  { first_name: 'Revathi', last_name: 'Nagarajan', group: 'VIP', gender: 'female', credit_limit: 25000, credit_days: 15, street: '57 Anna Nagar West' },
  { first_name: 'Hari', last_name: 'Prasad', group: 'VIP', gender: 'male', credit_limit: 30000, credit_days: 15, street: '24 Denkanikottai Road' },
  { first_name: 'Janaki', last_name: 'Ramachandran', group: 'VIP', gender: 'female', credit_limit: 25000, credit_days: 15, street: '16 R.S. Puram' },
  { first_name: 'Nandhini', last_name: 'Sekar', group: 'VIP', gender: 'female', credit_limit: 25000, credit_days: 15, street: '83 Periyar Nagar' },
  { first_name: 'Surya', last_name: 'Prakash', group: 'VIP', gender: 'male', credit_limit: 20000, credit_days: 15, street: '120 Rayakottai Road' },
  { first_name: 'Gayathri', last_name: 'Mohan', group: 'VIP', gender: 'female', credit_limit: 30000, credit_days: 15, street: '58 Velachery Bypass' },

  // Retail Walk-in Individual Accounts (CUS-0031 .. CUS-0050)
  { first_name: 'Arun', last_name: 'Vijayan', group: 'RETAIL', gender: 'male', street: '9 Old Bus Stand Road' },
  { first_name: 'Bhavani', last_name: 'Shankar', group: 'RETAIL', gender: 'female', street: '31 MGR Nagar' },
  { first_name: 'Saravanan', last_name: 'Perumal', group: 'RETAIL', gender: 'male', street: '104 Collectorate Road' },
  { first_name: 'Nithya', last_name: 'Murali', group: 'RETAIL', gender: 'female', street: '27 Gandhi Puram' },
  { first_name: 'Dinesh', last_name: 'Babu', group: 'RETAIL', gender: 'male', street: '66 Kamaraj Street' },
  { first_name: 'Pavithra', last_name: 'Selvaraj', group: 'RETAIL', gender: 'female', street: '15 Mettur Main Road' },
  { first_name: 'Gokul', last_name: 'Krishnan', group: 'RETAIL', gender: 'male', street: '48 Alagapuram' },
  { first_name: 'Sowmya', last_name: 'Srinivasan', group: 'RETAIL', gender: 'female', street: '77 Peelamedu' },
  { first_name: 'Raghu', last_name: 'varan', group: 'RETAIL', gender: 'male', street: '55 Brough Road' },
  { first_name: 'Lavanya', last_name: 'Kandasamy', group: 'RETAIL', gender: 'female', street: '132 Avinashi Bypass' },
  { first_name: 'Ashok', last_name: 'Rajendran', group: 'RETAIL', gender: 'male', street: '21 KK Nagar' },
  { first_name: 'Swathi', last_name: 'Balaji', group: 'RETAIL', gender: 'female', street: '39 Chromepet' },
  { first_name: 'Vinoth', last_name: 'KUMAR', group: 'RETAIL', gender: 'male', street: '85 Katpadi Main Road' },
  { first_name: 'Keerthana', last_name: 'Velu', group: 'RETAIL', gender: 'female', street: '14 Temple Street' },
  { first_name: 'Naveen', last_name: 'Chandar', group: 'RETAIL', gender: 'male', street: '91 Pennagaram Road' },
  { first_name: 'Preethi', last_name: 'Ramesh', group: 'RETAIL', gender: 'female', street: '42 Jayanagar 4th Block' },
  { first_name: 'Yogesh', last_name: 'Thangaraj', group: 'RETAIL', gender: 'male', street: '73 Mathigiri Main Road' },
  { first_name: 'Aishwarya', last_name: 'Subash', group: 'RETAIL', gender: 'female', status: 'inactive', street: '17 Gugai Main Road' },
  { first_name: 'Pradeep', last_name: 'Manickam', group: 'RETAIL', gender: 'male', status: 'inactive', street: '60 Pollachi Road' },
  { first_name: 'Mahesh', last_name: 'Doran', group: 'RETAIL', gender: 'male', status: 'blocked', street: '28 Omalur Main Road' },
];

const CORE_SHOWCASE_CUSTOMERS = [
  {
    customer_code: 'CUS-0001',
    group_code: 'RETAIL',
    customer_type: 'individual',
    first_name: 'Ravi',
    last_name: 'Kumar',
    business_name: null,
    display_name: 'Ravi Kumar',
    phone: '9876543210',
    email: 'ravi.kumar@example.com',
    gender: 'male',
    gst_registration_type: 'unregistered',
    gstin: null,
    pan_number: null,
    credit_limit: 0.0,
    credit_days: 0,
    status: 'active',
    addresses: [
      {
        address_type: 'both',
        address_name: 'Home',
        contact_person: 'Ravi Kumar',
        phone: '9876543210',
        address_line1: '12 Gandhi Road',
        city: 'Krishnagiri',
        district: 'Krishnagiri',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '635001',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: true,
      },
    ],
  },
  {
    customer_code: 'CUS-0002',
    group_code: 'VIP',
    customer_type: 'individual',
    first_name: 'Priya',
    last_name: null,
    business_name: null,
    display_name: 'Priya',
    phone: '9876501234',
    email: 'priya@example.com',
    gender: 'female',
    gst_registration_type: 'consumer',
    gstin: null,
    pan_number: null,
    credit_limit: 25000.0,
    credit_days: 15,
    status: 'active',
    addresses: [
      {
        address_type: 'both',
        address_name: 'Residence',
        contact_person: 'Priya',
        phone: '9876501234',
        address_line1: '45 Anna Nagar',
        city: 'Hosur',
        district: 'Krishnagiri',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '635109',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: true,
      },
    ],
  },
  {
    customer_code: 'CUS-0003',
    group_code: 'WHOLESALE',
    customer_type: 'business',
    first_name: 'Rajesh',
    last_name: null,
    business_name: 'Sri Lakshmi Textiles',
    display_name: 'Sri Lakshmi Textiles',
    phone: '9876512345',
    email: 'accounts@srilakshmitextiles.in',
    gender: null,
    gst_registration_type: 'regular',
    gstin: '33ABCDE1234F1Z5',
    pan_number: 'ABCDE1234F',
    credit_limit: 50000.0,
    credit_days: 30,
    status: 'active',
    addresses: [
      {
        address_type: 'billing',
        address_name: 'Registered Office',
        contact_person: 'Rajesh',
        phone: '9876512345',
        address_line1: '108 Main Bazaar Street',
        city: 'Salem',
        district: 'Salem',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '636001',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: false,
      },
      {
        address_type: 'shipping',
        address_name: 'Hosur Godown',
        contact_person: 'Suresh',
        phone: '9876512346',
        address_line1: '78 SIPCOT Industrial Estate',
        city: 'Hosur',
        district: 'Krishnagiri',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '635109',
        country: 'India',
        is_default_billing: false,
        is_default_shipping: true,
      },
    ],
    contacts: [
      {
        contact_name: 'Rajesh',
        designation: 'Owner',
        phone: '9876512345',
        email: 'rajesh@srilakshmitextiles.in',
        is_primary: true,
      },
      {
        contact_name: 'Suresh',
        designation: 'Purchase Manager',
        phone: '9876512346',
        email: 'suresh@srilakshmitextiles.in',
        is_primary: false,
      },
    ],
    documents: [
      {
        document_type: 'GST_CERTIFICATE',
        document_number: '33ABCDE1234F1Z5',
        file_name: 'gst_certificate.pdf',
        file_key: 'customers/samples/gst_certificate.pdf',
        file_url: '/uploads/customers/samples/gst_certificate.pdf',
        mime_type: 'application/pdf',
        file_size: 204800,
      },
      {
        document_type: 'PAN',
        document_number: 'ABCDE1234F',
        file_name: 'pan_card.pdf',
        file_key: 'customers/samples/pan_card.pdf',
        file_url: '/uploads/customers/samples/pan_card.pdf',
        mime_type: 'application/pdf',
        file_size: 102400,
      },
    ],
  },
  {
    customer_code: 'CUS-0004',
    group_code: 'RETAIL',
    customer_type: 'individual',
    first_name: 'Kumar',
    last_name: null,
    business_name: null,
    display_name: 'Kumar',
    phone: '9876523456',
    email: 'kumar@example.com',
    gender: 'male',
    gst_registration_type: 'unregistered',
    gstin: null,
    pan_number: null,
    credit_limit: 0.0,
    credit_days: 0,
    status: 'active',
    addresses: [
      {
        address_type: 'both',
        address_name: 'Home',
        contact_person: 'Kumar',
        phone: '9876523456',
        address_line1: '58 Market Street',
        city: 'Krishnagiri',
        district: 'Krishnagiri',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '635001',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: true,
      },
    ],
  },
];

const buildAdditionalCustomers = () => {
  return ADDITIONAL_CUSTOMER_SPECS.map((spec, index) => {
    const seqNum = index + 5; // 5 .. 50
    const customerCode = `CUS-${String(seqNum).padStart(4, '0')}`;
    const loc = LOCATION_CATALOG[index % LOCATION_CATALOG.length];
    const phone = `98450${String(10000 + seqNum * 137).slice(0, 5)}`;
    const isBusiness = Boolean(spec.business_name);
    const normalizedLast = spec.last_name
      ? spec.last_name.charAt(0).toUpperCase() + spec.last_name.slice(1).toLowerCase()
      : null;
    const displayName = isBusiness
      ? spec.business_name
      : `${spec.first_name}${normalizedLast ? ` ${normalizedLast}` : ''}`;
    const emailSlug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const pan = spec.pan || null;
    const gstin = isBusiness && pan ? `${loc.state_code}${pan}1Z5` : null;

    const addresses = isBusiness
      ? [
          {
            address_type: 'billing',
            address_name: 'Registered Office',
            contact_person: spec.first_name,
            phone,
            address_line1: spec.street,
            city: loc.city,
            district: loc.district,
            state: loc.state,
            state_code: loc.state_code,
            postal_code: loc.postal_code,
            country: 'India',
            is_default_billing: true,
            is_default_shipping: false,
          },
          {
            address_type: 'shipping',
            address_name: 'Dispatch Godown',
            contact_person: `${spec.first_name} Store`,
            phone,
            address_line1: `${seqNum} Industrial Estate Road`,
            city: loc.city,
            district: loc.district,
            state: loc.state,
            state_code: loc.state_code,
            postal_code: loc.postal_code,
            country: 'India',
            is_default_billing: false,
            is_default_shipping: true,
          },
        ]
      : [
          {
            address_type: 'both',
            address_name: 'Home',
            contact_person: displayName,
            phone,
            address_line1: spec.street,
            city: loc.city,
            district: loc.district,
            state: loc.state,
            state_code: loc.state_code,
            postal_code: loc.postal_code,
            country: 'India',
            is_default_billing: true,
            is_default_shipping: true,
          },
        ];

    const contacts = isBusiness
      ? [
          {
            contact_name: spec.first_name,
            designation: spec.designation || 'Owner',
            phone,
            email: `${emailSlug}.${seqNum}@example.in`,
            is_primary: true,
          },
        ]
      : [];

    const documents = isBusiness && gstin
      ? [
          {
            document_type: 'GST_CERTIFICATE',
            document_number: gstin,
            file_name: `${customerCode.toLowerCase()}-gst.pdf`,
            file_key: `customers/samples/${customerCode.toLowerCase()}-gst.pdf`,
            file_url: `/uploads/customers/samples/${customerCode.toLowerCase()}-gst.pdf`,
            mime_type: 'application/pdf',
            file_size: 163840,
          },
        ]
      : [];

    return {
      customer_code: customerCode,
      group_code: spec.group,
      customer_type: isBusiness ? 'business' : 'individual',
      first_name: spec.first_name,
      last_name: normalizedLast,
      business_name: spec.business_name || null,
      display_name: displayName,
      phone,
      email: `${emailSlug}.${seqNum}@example.com`,
      gender: spec.gender || null,
      gst_registration_type: spec.gst || (spec.group === 'VIP' ? 'consumer' : 'unregistered'),
      gstin,
      pan_number: pan,
      credit_limit: spec.credit_limit ?? 0.0,
      credit_days: spec.credit_days ?? 0,
      status: spec.status || 'active',
      addresses,
      contacts,
      documents,
    };
  });
};

export const REALISTIC_CUSTOMERS = [
  ...CORE_SHOWCASE_CUSTOMERS,
  ...buildAdditionalCustomers(),
];

export const REALISTIC_SAMPLE_LEDGER_ENTRIES = [
  {
    customer_code: 'CUS-0001',
    transaction_no: 'CT-00001',
    transaction_type: 'sale',
    reference_type: 'sales',
    reference_id: 501,
    reference_no: 'INV-0001',
    debit_amount: 5000.0,
    credit_amount: 0.0,
    description: 'Sales invoice INV-0001',
  },
  {
    customer_code: 'CUS-0001',
    transaction_no: 'CT-00002',
    transaction_type: 'sale_payment',
    reference_type: 'sales_payment',
    reference_id: 501,
    reference_no: 'INV-0001',
    debit_amount: 0.0,
    credit_amount: 2000.0,
    description: 'Payment at billing for INV-0001',
  },
  {
    customer_code: 'CUS-0002',
    transaction_no: 'CT-00003',
    transaction_type: 'sale',
    reference_type: 'sales',
    reference_id: 502,
    reference_no: 'INV-0002',
    debit_amount: 3500.0,
    credit_amount: 0.0,
    description: 'Sales invoice INV-0002',
  },
  {
    customer_code: 'CUS-0002',
    transaction_no: 'CT-00004',
    transaction_type: 'sale_payment',
    reference_type: 'sales_payment',
    reference_id: 502,
    reference_no: 'INV-0002',
    debit_amount: 0.0,
    credit_amount: 3500.0,
    description: 'Payment at billing for INV-0002',
  },
  {
    customer_code: 'CUS-0005',
    transaction_no: 'CT-00007',
    transaction_type: 'opening_balance',
    reference_type: 'opening',
    reference_id: null,
    reference_no: 'OB-2026',
    debit_amount: 18500.0,
    credit_amount: 0.0,
    description: 'Opening receivable balance carried forward',
  },
  {
    customer_code: 'CUS-0006',
    transaction_no: 'CT-00008',
    transaction_type: 'sale',
    reference_type: 'sales',
    reference_id: 504,
    reference_no: 'INV-0004',
    debit_amount: 24000.0,
    credit_amount: 0.0,
    description: 'Wholesale silk saree order INV-0004',
  },
  {
    customer_code: 'CUS-0007',
    transaction_no: 'CT-00009',
    transaction_type: 'sale',
    reference_type: 'sales',
    reference_id: 505,
    reference_no: 'INV-0005',
    debit_amount: 16200.0,
    credit_amount: 0.0,
    description: 'Wholesale garment lot INV-0005',
  },
  {
    customer_code: 'CUS-0008',
    transaction_no: 'CT-00010',
    transaction_type: 'sale',
    reference_type: 'sales',
    reference_id: 506,
    reference_no: 'INV-0006',
    debit_amount: 32000.0,
    credit_amount: 0.0,
    description: 'Wholesale handloom order INV-0006',
  },
  {
    customer_code: 'CUS-0019',
    transaction_no: 'CT-00011',
    transaction_type: 'sale',
    reference_type: 'sales',
    reference_id: 507,
    reference_no: 'INV-0007',
    debit_amount: 8900.0,
    credit_amount: 0.0,
    description: 'VIP festive purchase INV-0007',
  },
  {
    customer_code: 'CUS-0019',
    transaction_no: 'CT-00012',
    transaction_type: 'sales_return',
    reference_type: 'sales_return',
    reference_id: 601,
    reference_no: 'SR-0001',
    debit_amount: 0.0,
    credit_amount: 1400.0,
    description: 'Size exchange return SR-0001',
  },
];

export const REALISTIC_SAMPLE_RECEIPTS = [
  {
    customer_code: 'CUS-0001',
    receipt_no: 'CR-00001',
    transaction_no: 'CT-00005',
    amount: 1000.0,
    payment_method: 'cash',
    status: 'posted',
    notes: 'Later cash receipt against INV-0001',
    allocations: [{ sales_id: 501, allocated_amount: 1000.0 }],
  },
  {
    customer_code: 'CUS-0003',
    receipt_no: 'CR-00002',
    transaction_no: 'CT-00006',
    amount: 5000.0,
    payment_method: 'upi',
    reference_no: 'UPI-634901234',
    status: 'posted',
    notes: 'Advance/receipt payment via UPI',
    allocations: [{ sales_id: 503, allocated_amount: 5000.0 }],
  },
  {
    customer_code: 'CUS-0005',
    receipt_no: 'CR-00003',
    transaction_no: 'CT-00013',
    amount: 8500.0,
    payment_method: 'neft',
    reference_no: 'NEFT-88291002',
    status: 'posted',
    notes: 'NEFT settlement towards opening balance',
    allocations: [],
  },
  {
    customer_code: 'CUS-0006',
    receipt_no: 'CR-00004',
    transaction_no: 'CT-00014',
    amount: 12000.0,
    payment_method: 'bank_transfer',
    reference_no: 'IMPS-44109281',
    status: 'posted',
    notes: 'Part payment against INV-0004',
    allocations: [{ sales_id: 504, allocated_amount: 12000.0 }],
  },
  {
    customer_code: 'CUS-0008',
    receipt_no: 'CR-00005',
    transaction_no: 'CT-00015',
    amount: 15000.0,
    payment_method: 'cheque',
    reference_no: 'CHQ-774011',
    notes: 'Cheque payment for INV-0006',
    status: 'posted',
    allocations: [{ sales_id: 506, allocated_amount: 15000.0 }],
  },
];

export const seedCustomers = async ({ companyId, pool: customPool } = {}) => {
  const pool = customPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let targetCompanies = [];
    if (companyId) {
      const compRes = await client.query(
        'SELECT id, company_name, company_code FROM companies WHERE id = $1',
        [companyId]
      );
      if (compRes.rows.length === 0) {
        throw new Error(`Company with ID ${companyId} not found in database.`);
      }
      targetCompanies = compRes.rows;
    } else {
      const allCompRes = await client.query(
        'SELECT id, company_name, company_code FROM companies ORDER BY id ASC'
      );
      targetCompanies = allCompRes.rows;
    }

    if (targetCompanies.length === 0) {
      throw new Error('No existing companies found in database to seed customers for.');
    }

    console.log(
      `⏳ Starting Customer Management Seeding across ${targetCompanies.length} existing company/companies (${REALISTIC_CUSTOMERS.length} customers each)...`
    );

    let totalGroupsSeeded = 0;
    let totalCustomersSeeded = 0;
    let totalAddressesSeeded = 0;
    let totalContactsSeeded = 0;
    let totalDocumentsSeeded = 0;
    let totalTransactionsSeeded = 0;
    let totalReceiptsSeeded = 0;
    let totalAllocationsSeeded = 0;

    for (const company of targetCompanies) {
      const cId = Number(company.id);

      const branchRes = await client.query(
        `SELECT id FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC LIMIT 1`,
        [cId]
      );
      const defaultBranchId = branchRes.rows[0]?.id ? Number(branchRes.rows[0].id) : null;

      // 1. Seed Customer Groups
      const groupIdByCode = new Map();
      for (const grp of REALISTIC_CUSTOMER_GROUPS) {
        const res = await client.query(
          `
            INSERT INTO customer_groups (
              company_id, group_code, group_name, description,
              default_credit_limit, default_credit_days, is_active
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (company_id, group_code)
            DO UPDATE SET
              group_name = EXCLUDED.group_name,
              description = EXCLUDED.description,
              default_credit_limit = EXCLUDED.default_credit_limit,
              default_credit_days = EXCLUDED.default_credit_days,
              updated_at = NOW()
            RETURNING id, group_code
          `,
          [
            cId,
            grp.group_code,
            grp.group_name,
            grp.description,
            grp.default_credit_limit,
            grp.default_credit_days,
            grp.is_active,
          ]
        );
        groupIdByCode.set(grp.group_code, Number(res.rows[0].id));
        totalGroupsSeeded++;
      }

      // 2. Seed 50 Customers, Addresses, Contacts, and Documents
      const customerIdByCode = new Map();
      for (const cust of REALISTIC_CUSTOMERS) {
        const groupId = groupIdByCode.get(cust.group_code) || null;
        const custRes = await client.query(
          `
            INSERT INTO customers (
              company_id, customer_group_id, customer_code, customer_type,
              first_name, last_name, business_name, display_name,
              phone, email, gender, gst_registration_type, gstin, pan_number,
              credit_limit, credit_days, status
            ) VALUES (
              $1, $2, $3, $4,
              $5, $6, $7, $8,
              $9, $10, $11, $12, $13, $14,
              $15, $16, $17
            )
            ON CONFLICT (company_id, customer_code)
            DO UPDATE SET
              customer_group_id = EXCLUDED.customer_group_id,
              display_name = EXCLUDED.display_name,
              phone = EXCLUDED.phone,
              gstin = EXCLUDED.gstin,
              credit_limit = EXCLUDED.credit_limit,
              credit_days = EXCLUDED.credit_days,
              status = EXCLUDED.status,
              updated_at = NOW()
            RETURNING id
          `,
          [
            cId,
            groupId,
            cust.customer_code,
            cust.customer_type,
            cust.first_name,
            cust.last_name,
            cust.business_name,
            cust.display_name,
            cust.phone,
            cust.email,
            cust.gender ?? null,
            cust.gst_registration_type,
            cust.gstin,
            cust.pan_number,
            cust.credit_limit,
            cust.credit_days,
            cust.status,
          ]
        );
        const customerId = Number(custRes.rows[0].id);
        customerIdByCode.set(cust.customer_code, customerId);
        totalCustomersSeeded++;

        // Addresses (insert only if customer currently has none)
        const existingAddr = await client.query(
          `SELECT 1 FROM customer_addresses WHERE company_id = $1 AND customer_id = $2 LIMIT 1`,
          [cId, customerId]
        );
        if (existingAddr.rowCount === 0 && Array.isArray(cust.addresses)) {
          for (const addr of cust.addresses) {
            await client.query(
              `
                INSERT INTO customer_addresses (
                  company_id, customer_id, address_type, address_name,
                  contact_person, phone, address_line1, city, district,
                  state, state_code, postal_code, country,
                  is_default_billing, is_default_shipping
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
              `,
              [
                cId,
                customerId,
                addr.address_type,
                addr.address_name,
                addr.contact_person,
                addr.phone,
                addr.address_line1,
                addr.city,
                addr.district,
                addr.state,
                addr.state_code,
                addr.postal_code,
                addr.country,
                addr.is_default_billing,
                addr.is_default_shipping,
              ]
            );
            totalAddressesSeeded++;
          }
        }

        // Contacts
        if (Array.isArray(cust.contacts) && cust.contacts.length > 0) {
          const existingContacts = await client.query(
            `SELECT 1 FROM customer_contacts WHERE company_id = $1 AND customer_id = $2 LIMIT 1`,
            [cId, customerId]
          );
          if (existingContacts.rowCount === 0) {
            for (const contact of cust.contacts) {
              await client.query(
                `
                  INSERT INTO customer_contacts (
                    company_id, customer_id, contact_name, designation,
                    phone, email, is_primary, is_active
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
                `,
                [
                  cId,
                  customerId,
                  contact.contact_name,
                  contact.designation,
                  contact.phone,
                  contact.email,
                  contact.is_primary,
                ]
              );
              totalContactsSeeded++;
            }
          }
        }

        // Documents
        if (Array.isArray(cust.documents) && cust.documents.length > 0) {
          const existingDocs = await client.query(
            `SELECT 1 FROM customer_documents WHERE company_id = $1 AND customer_id = $2 LIMIT 1`,
            [cId, customerId]
          );
          if (existingDocs.rowCount === 0) {
            for (const doc of cust.documents) {
              await client.query(
                `
                  INSERT INTO customer_documents (
                    company_id, customer_id, document_type, document_number,
                    file_name, file_key, file_url, mime_type, file_size
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                `,
                [
                  cId,
                  customerId,
                  doc.document_type,
                  doc.document_number,
                  doc.file_name,
                  doc.file_key,
                  doc.file_url,
                  doc.mime_type,
                  doc.file_size,
                ]
              );
              totalDocumentsSeeded++;
            }
          }
        }
      }

      // 3. Seed Sample Sales, Opening Balance & Return Ledger Entries
      for (const tx of REALISTIC_SAMPLE_LEDGER_ENTRIES) {
        const customerId = customerIdByCode.get(tx.customer_code);
        if (!customerId) continue;

        const existingTx = await client.query(
          `SELECT id FROM customer_transactions WHERE company_id = $1 AND transaction_no = $2`,
          [cId, tx.transaction_no]
        );
        if (existingTx.rowCount === 0) {
          await client.query(
            `
              INSERT INTO customer_transactions (
                company_id, branch_id, customer_id,
                transaction_no, transaction_type,
                reference_type, reference_id, reference_no,
                debit_amount, credit_amount, description
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            `,
            [
              cId,
              defaultBranchId,
              customerId,
              tx.transaction_no,
              tx.transaction_type,
              tx.reference_type,
              tx.reference_id,
              tx.reference_no,
              tx.debit_amount,
              tx.credit_amount,
              tx.description,
            ]
          );
          totalTransactionsSeeded++;
        }
      }

      // 4. Seed Customer Receipts, Receipt Credit Ledger Entries, and Invoice Allocations
      for (const rec of REALISTIC_SAMPLE_RECEIPTS) {
        const customerId = customerIdByCode.get(rec.customer_code);
        if (!customerId) continue;

        const existingRec = await client.query(
          `SELECT id FROM customer_receipts WHERE company_id = $1 AND receipt_no = $2`,
          [cId, rec.receipt_no]
        );
        if (existingRec.rowCount === 0) {
          const recRes = await client.query(
            `
              INSERT INTO customer_receipts (
                company_id, branch_id, customer_id,
                receipt_no, amount, payment_method, reference_no, notes, status
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              RETURNING id
            `,
            [
              cId,
              defaultBranchId,
              customerId,
              rec.receipt_no,
              rec.amount,
              rec.payment_method,
              rec.reference_no ?? null,
              rec.notes ?? null,
              rec.status,
            ]
          );
          const receiptId = Number(recRes.rows[0].id);
          totalReceiptsSeeded++;

          const existingReceiptTx = await client.query(
            `SELECT id FROM customer_transactions WHERE company_id = $1 AND transaction_no = $2`,
            [cId, rec.transaction_no]
          );
          if (existingReceiptTx.rowCount === 0) {
            await client.query(
              `
                INSERT INTO customer_transactions (
                  company_id, branch_id, customer_id,
                  transaction_no, transaction_type,
                  reference_type, reference_id, reference_no,
                  debit_amount, credit_amount, description
                ) VALUES ($1, $2, $3, $4, 'receipt', 'customer_receipt', $5, $6, 0, $7, $8)
              `,
              [
                cId,
                defaultBranchId,
                customerId,
                rec.transaction_no,
                receiptId,
                rec.receipt_no,
                rec.amount,
                rec.notes,
              ]
            );
            totalTransactionsSeeded++;
          }

          if (Array.isArray(rec.allocations)) {
            for (const alloc of rec.allocations) {
              await client.query(
                `
                  INSERT INTO customer_receipt_allocations (
                    company_id, customer_id, receipt_id, sales_id, allocated_amount
                  ) VALUES ($1, $2, $3, $4, $5)
                  ON CONFLICT (receipt_id, sales_id) DO NOTHING
                `,
                [cId, customerId, receiptId, alloc.sales_id, alloc.allocated_amount]
              );
              totalAllocationsSeeded++;
            }
          }
        }
      }
    }

    await client.query('COMMIT');

    console.log(
      `\n🎉 [SEEDER:CUSTOMERS] Seeding Completed! (${totalCustomersSeeded} customers across ${targetCompanies.length} company/companies)`
    );

    return {
      totalCompanies: targetCompanies.length,
      totalGroupsSeeded,
      totalCustomersSeeded,
      totalAddressesSeeded,
      totalContactsSeeded,
      totalDocumentsSeeded,
      totalTransactionsSeeded,
      totalReceiptsSeeded,
      totalAllocationsSeeded,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding customers:', error.message);
    throw error;
  } finally {
    client.release();
  }
};

// Standalone execution support
if (process.argv[1] && process.argv[1].endsWith('customer.seeder.js')) {
  import('dotenv').then((dotenv) => {
    dotenv.default.config();
    import('../connection.js').then(async ({ connectDatabase }) => {
      try {
        await connectDatabase();
        const stats = await seedCustomers();
        console.log('\n✅ [SEEDER:CUSTOMERS] Standalone customer seeding complete:');
        console.log(`   - Customer Groups   : ${stats.totalGroupsSeeded}`);
        console.log(`   - Customers         : ${stats.totalCustomersSeeded}`);
        console.log(`   - Addresses         : ${stats.totalAddressesSeeded}`);
        console.log(`   - Contacts          : ${stats.totalContactsSeeded}`);
        console.log(`   - Documents         : ${stats.totalDocumentsSeeded}`);
        console.log(`   - Ledger Txns       : ${stats.totalTransactionsSeeded}`);
        console.log(`   - Receipts          : ${stats.totalReceiptsSeeded}`);
        console.log(`   - Allocations       : ${stats.totalAllocationsSeeded}`);
        process.exit(0);
      } catch (err) {
        console.error('❌ [SEEDER:CUSTOMERS] Standalone seeding failed:', err.message);
        process.exit(1);
      }
    });
  });
}

export default {
  REALISTIC_CUSTOMER_GROUPS,
  REALISTIC_CUSTOMERS,
  REALISTIC_SAMPLE_LEDGER_ENTRIES,
  REALISTIC_SAMPLE_RECEIPTS,
  seedCustomers,
};
