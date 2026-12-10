import { getDatabasePool } from '../connection.js';

export const REALISTIC_SUPPLIER_GROUPS = [
  {
    group_code: 'TEXTILE',
    group_name: 'Textile Wholesalers',
    description: 'Wholesale textile traders, saree depots, and ethnicwear bulk suppliers',
    default_credit_limit: 100000.0,
    default_credit_days: 30,
    is_active: true,
  },
  {
    group_code: 'GARMENT',
    group_name: 'Garment Manufacturers',
    description: 'Direct apparel factories, knitwear units, and stitching manufacturers',
    default_credit_limit: 200000.0,
    default_credit_days: 45,
    is_active: true,
  },
  {
    group_code: 'FABRIC',
    group_name: 'Fabric Suppliers',
    description: 'Silk, cotton, linen, chiffon, and handloom grey/dyed fabric mills',
    default_credit_limit: 150000.0,
    default_credit_days: 30,
    is_active: true,
  },
  {
    group_code: 'ACCESSORY',
    group_name: 'Accessories Suppliers',
    description: 'Dupattas, laces, borders, footwear, packaging, and trimming vendors',
    default_credit_limit: 50000.0,
    default_credit_days: 15,
    is_active: true,
  },
];

const LOCATION_CATALOG = [
  { city: 'Tiruppur', district: 'Tiruppur', state: 'Tamil Nadu', state_code: '33', postal_code: '641601' },
  { city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', state_code: '33', postal_code: '641018' },
  { city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', state_code: '33', postal_code: '600017' },
  { city: 'Erode', district: 'Erode', state: 'Tamil Nadu', state_code: '33', postal_code: '638001' },
  { city: 'Kanchipuram', district: 'Kanchipuram', state: 'Tamil Nadu', state_code: '33', postal_code: '631501' },
  { city: 'Salem', district: 'Salem', state: 'Tamil Nadu', state_code: '33', postal_code: '636001' },
  { city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', state_code: '33', postal_code: '625001' },
  { city: 'Surat', district: 'Surat', state: 'Gujarat', state_code: '24', postal_code: '395002' },
  { city: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', state_code: '24', postal_code: '380002' },
  { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', state_code: '29', postal_code: '560053' },
  { city: 'Mumbai', district: 'Mumbai Suburban', state: 'Maharashtra', state_code: '27', postal_code: '400001' },
  { city: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', state_code: '08', postal_code: '302003' },
];

const BANK_TEMPLATES = [
  { bank_name: 'State Bank of India', branch_name: 'Commercial Textile Branch', ifsc_code: 'SBIN0000845', upi_handle: 'sbi' },
  { bank_name: 'HDFC Bank', branch_name: 'Business Banking Hub', ifsc_code: 'HDFC0000251', upi_handle: 'hdfcbank' },
  { bank_name: 'ICICI Bank', branch_name: 'Trade Services Branch', ifsc_code: 'ICIC0000009', upi_handle: 'icici' },
  { bank_name: 'Karur Vysya Bank', branch_name: 'Industrial Estate Branch', ifsc_code: 'KVBL0001122', upi_handle: 'kvb' },
  { bank_name: 'Axis Bank', branch_name: 'Commercial SME Centre', ifsc_code: 'UTIB0000115', upi_handle: 'axisbank' },
  { bank_name: 'Canara Bank', branch_name: 'Weaver Guild Branch', ifsc_code: 'CNRB0001204', upi_handle: 'cnrb' },
];

const CORE_SHOWCASE_SUPPLIERS = [
  {
    supplier_code: 'SUP-0001',
    group_code: 'TEXTILE',
    supplier_type: 'business',
    supplier_name: 'Sri Lakshmi Textile Traders',
    display_name: 'Sri Lakshmi Textile Traders',
    contact_person: 'Ramesh Kumar',
    phone: '9876543210',
    alternate_phone: '9876543214',
    email: 'accounts@srilakshmitextile.in',
    website: 'https://srilakshmitextile.in',
    gst_registration_type: 'regular',
    pan_number: 'AAACS1001A',
    gstin: '33AAACS1001A1Z5',
    credit_limit: 100000.0,
    credit_days: 30,
    opening_balance: 10000.0,
    opening_balance_type: 'payable',
    notes: 'Primary Tiruppur textile wholesaler',
    status: 'active',
    addresses: [
      {
        address_type: 'both',
        address_name: 'Main Office',
        contact_person: 'Ramesh Kumar',
        phone: '9876543210',
        address_line1: '18 Kumaran Road, Kongu Nagar',
        city: 'Tiruppur',
        district: 'Tiruppur',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '641601',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: true,
      },
    ],
    contacts: [
      {
        contact_name: 'Ramesh Kumar',
        designation: 'Owner',
        phone: '9876543210',
        email: 'ramesh@srilakshmitextile.in',
        is_primary: true,
      },
      {
        contact_name: 'Karthik',
        designation: 'Sales Manager',
        phone: '9876543214',
        email: 'karthik@srilakshmitextile.in',
        is_primary: false,
      },
    ],
    bank_accounts: [
      {
        bank_name: 'State Bank of India',
        branch_name: 'Tiruppur Main',
        account_holder_name: 'Sri Lakshmi Textile Traders',
        account_number: '301122330001',
        account_type: 'current',
        ifsc_code: 'SBIN0000845',
        upi_id: 'srilakshmitextile@sbi',
        is_primary: true,
      },
    ],
    documents: [
      {
        document_type: 'gst',
        document_number: '33AAACS1001A1Z5',
        file_name: 'sri-lakshmi-gst-cert.pdf',
        file_key: 'suppliers/samples/sup-0001/sri-lakshmi-gst-cert.pdf',
        file_url: '/uploads/suppliers/samples/sup-0001/sri-lakshmi-gst-cert.pdf',
        mime_type: 'application/pdf',
        file_size: 184320,
        expiry_date: null,
      },
      {
        document_type: 'pan',
        document_number: 'AAACS1001A',
        file_name: 'sri-lakshmi-pan.pdf',
        file_key: 'suppliers/samples/sup-0001/sri-lakshmi-pan.pdf',
        file_url: '/uploads/suppliers/samples/sup-0001/sri-lakshmi-pan.pdf',
        mime_type: 'application/pdf',
        file_size: 102400,
        expiry_date: null,
      },
    ],
  },
  {
    supplier_code: 'SUP-0002',
    group_code: 'GARMENT',
    supplier_type: 'business',
    supplier_name: 'Kovai Garments Manufacturing',
    display_name: 'Kovai Garments Manufacturing',
    contact_person: 'Suresh Kumar',
    phone: '9876543211',
    alternate_phone: null,
    email: 'accounts@kovaigarments.in',
    website: 'https://kovaigarments.in',
    gst_registration_type: 'regular',
    pan_number: 'AAACK1002B',
    gstin: '33AAACK1002B1Z5',
    credit_limit: 200000.0,
    credit_days: 45,
    opening_balance: 10000.0,
    opening_balance_type: 'advance',
    notes: 'Direct garment factory supplying shirts, kurtis & casualwear',
    status: 'active',
    addresses: [
      {
        address_type: 'both',
        address_name: 'Factory Address',
        contact_person: 'Suresh Kumar',
        phone: '9876543211',
        address_line1: '45 Avinashi Industrial Estate, Peelamedu',
        city: 'Coimbatore',
        district: 'Coimbatore',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '641018',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: true,
      },
    ],
    contacts: [
      {
        contact_name: 'Suresh Kumar',
        designation: 'Managing Director',
        phone: '9876543211',
        email: 'suresh@kovaigarments.in',
        is_primary: true,
      },
    ],
    bank_accounts: [
      {
        bank_name: 'HDFC Bank',
        branch_name: 'Avinashi Road Coimbatore',
        account_holder_name: 'Kovai Garments Manufacturing',
        account_number: '502000110002',
        account_type: 'current',
        ifsc_code: 'HDFC0000251',
        upi_id: 'kovaigarments@hdfcbank',
        is_primary: true,
      },
    ],
    documents: [
      {
        document_type: 'gst',
        document_number: '33AAACK1002B1Z5',
        file_name: 'kovai-garments-gst.pdf',
        file_key: 'suppliers/samples/sup-0002/kovai-garments-gst.pdf',
        file_url: '/uploads/suppliers/samples/sup-0002/kovai-garments-gst.pdf',
        mime_type: 'application/pdf',
        file_size: 192512,
        expiry_date: null,
      },
      {
        document_type: 'agreement',
        document_number: 'AGR-KOVAI-2026',
        file_name: 'kovai-manufacturing-agreement.pdf',
        file_key: 'suppliers/samples/sup-0002/kovai-manufacturing-agreement.pdf',
        file_url: '/uploads/suppliers/samples/sup-0002/kovai-manufacturing-agreement.pdf',
        mime_type: 'application/pdf',
        file_size: 245760,
        expiry_date: '2028-03-31',
      },
    ],
  },
  {
    supplier_code: 'SUP-0003',
    group_code: 'FABRIC',
    supplier_type: 'business',
    supplier_name: 'Chennai Silk and Cotton House',
    display_name: 'Chennai Silk and Cotton House',
    contact_person: 'Arun Prakash',
    phone: '9876543212',
    alternate_phone: null,
    email: 'billing@chennaisilkhouse.in',
    website: 'https://chennaisilkhouse.in',
    gst_registration_type: 'regular',
    pan_number: 'AAACC1003C',
    gstin: '33AAACC1003C1Z5',
    credit_limit: 150000.0,
    credit_days: 30,
    opening_balance: 18000.0,
    opening_balance_type: 'payable',
    notes: 'Kanchipuram silk & pure cotton fabric house',
    status: 'active',
    addresses: [
      {
        address_type: 'both',
        address_name: 'Main Branch',
        contact_person: 'Arun Prakash',
        phone: '9876543212',
        address_line1: '72 Usman Road, T Nagar',
        city: 'Chennai',
        district: 'Chennai',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '600017',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: true,
      },
    ],
    contacts: [
      {
        contact_name: 'Arun Prakash',
        designation: 'Owner',
        phone: '9876543212',
        email: 'arun@chennaisilkhouse.in',
        is_primary: true,
      },
    ],
    bank_accounts: [
      {
        bank_name: 'ICICI Bank',
        branch_name: 'T Nagar Chennai',
        account_holder_name: 'Chennai Silk and Cotton House',
        account_number: '000905001003',
        account_type: 'current',
        ifsc_code: 'ICIC0000009',
        upi_id: 'chennaisilk@icici',
        is_primary: true,
      },
    ],
    documents: [
      {
        document_type: 'gst',
        document_number: '33AAACC1003C1Z5',
        file_name: 'chennai-silk-gst.pdf',
        file_key: 'suppliers/samples/sup-0003/chennai-silk-gst.pdf',
        file_url: '/uploads/suppliers/samples/sup-0003/chennai-silk-gst.pdf',
        mime_type: 'application/pdf',
        file_size: 163840,
        expiry_date: null,
      },
    ],
  },
  {
    supplier_code: 'SUP-0004',
    group_code: 'ACCESSORY',
    supplier_type: 'business',
    supplier_name: 'Fashion Accessories Depot',
    display_name: 'Fashion Accessories Depot',
    contact_person: 'Vijay',
    phone: '9876543213',
    alternate_phone: null,
    email: 'vijay@fashionaccessoriesdepot.in',
    website: null,
    gst_registration_type: 'unregistered',
    pan_number: null,
    gstin: null,
    credit_limit: 50000.0,
    credit_days: 15,
    opening_balance: 5000.0,
    opening_balance_type: 'payable',
    notes: 'Laces, buttons, hangers, dupattas & trimmings depot',
    status: 'active',
    addresses: [
      {
        address_type: 'both',
        address_name: 'Warehouse',
        contact_person: 'Vijay',
        phone: '9876543213',
        address_line1: '88 Brough Road Textile Complex',
        city: 'Erode',
        district: 'Erode',
        state: 'Tamil Nadu',
        state_code: '33',
        postal_code: '638001',
        country: 'India',
        is_default_billing: true,
        is_default_shipping: true,
      },
    ],
    contacts: [
      {
        contact_name: 'Vijay',
        designation: 'Sales Executive',
        phone: '9876543213',
        email: 'vijay@fashionaccessoriesdepot.in',
        is_primary: true,
      },
    ],
    bank_accounts: [
      {
        bank_name: 'Karur Vysya Bank',
        branch_name: 'Erode Town',
        account_holder_name: 'Fashion Accessories Depot',
        account_number: '112200330004',
        account_type: 'current',
        ifsc_code: 'KVBL0001122',
        upi_id: 'fashiondepot@kvb',
        is_primary: true,
      },
    ],
    documents: [
      {
        document_type: 'license',
        document_number: 'UDYAM-TN-06-0004',
        file_name: 'udyam-certificate.pdf',
        file_key: 'suppliers/samples/sup-0004/udyam-certificate.pdf',
        file_url: '/uploads/suppliers/samples/sup-0004/udyam-certificate.pdf',
        mime_type: 'application/pdf',
        file_size: 131072,
        expiry_date: '2029-12-31',
      },
    ],
  },
];

// Additional 46 suppliers (SUP-0005 .. SUP-0050)
const ADDITIONAL_SUPPLIER_SPECS = [
  // TEXTILE (SUP-0005 .. SUP-0016)
  { supplier_name: 'Kanchi Kamakshi Silk Traders', group_code: 'TEXTILE', contact_person: 'Natarajan V', secondary_contact: 'Senthil K', designation: 'Managing Partner', gst: 'regular', locIdx: 4, street: '42 Gandhi Road' },
  { supplier_name: 'Surat Ring Road Saree Mart', group_code: 'TEXTILE', contact_person: 'Harshadbhai Patel', designation: 'Director', gst: 'regular', locIdx: 7, street: '104 New Textile Market' },
  { supplier_name: 'Madurai Sungudi Textile Agency', group_code: 'TEXTILE', contact_person: 'Pandian T', secondary_contact: 'Muthu R', designation: 'Proprietor', gst: 'regular', locIdx: 6, street: '51 South Masi Street' },
  { supplier_name: 'Chickpet Bridal Saree Wholesalers', group_code: 'TEXTILE', contact_person: 'Prakash Jain', designation: 'Partner', gst: 'regular', locIdx: 9, street: '302 Chickpet Main Road' },
  { supplier_name: 'Salem Handloom Vesti Depot', group_code: 'TEXTILE', contact_person: 'Kandasamy R', designation: 'Proprietor', gst: 'composition', credit_limit: 85000, locIdx: 5, street: '26 Gugai Weaver Street' },
  { supplier_name: 'Arni Pure Zari Silks Syndicate', group_code: 'TEXTILE', contact_person: 'Velmurugan N', designation: 'Owner', gst: 'regular', locIdx: 4, street: '19 Arni Main Bazaar' },
  { supplier_name: 'Jaipur Bandhani Wholesale House', group_code: 'TEXTILE', contact_person: 'Mahendra Rathore', designation: 'Director', gst: 'regular', locIdx: 11, street: '214 Johari Bazaar' },
  { supplier_name: 'Ahmedabad Sindhi Market Textiles', group_code: 'TEXTILE', contact_person: 'Krunal Shah', designation: 'Partner', gst: 'regular', locIdx: 8, street: '92 Sindhi Market' },
  { supplier_name: 'Crawford Market Ethnic Traders', group_code: 'TEXTILE', contact_person: 'Imran Merchant', secondary_contact: 'Faizal M', designation: 'Sales Director', gst: 'regular', locIdx: 10, street: '110 Crawford Market' },
  { supplier_name: 'Kongu Naddu Saree Distributors', group_code: 'TEXTILE', contact_person: 'Balasubramanian P', designation: 'Owner', gst: 'regular', locIdx: 0, street: '64 Palladam Road' },
  { supplier_name: 'Pothys Wholesale Partner Supply', group_code: 'TEXTILE', contact_person: 'Subramanian V', designation: 'Wholesale Head', gst: 'regular', locIdx: 2, street: '15 Panagal Park Rd' },
  { supplier_name: 'Aadhya Designer Dupatta Wholesale', group_code: 'TEXTILE', contact_person: 'Meenakshi Sundaram', designation: 'Proprietor', gst: 'composition', credit_limit: 90000, status: 'inactive', locIdx: 7, street: '55 Salabatpura Mandi' },

  // GARMENT (SUP-0017 .. SUP-0028)
  { supplier_name: 'Tiruppur Combed Knitwears Ltd', group_code: 'GARMENT', contact_person: 'Murugesan K', secondary_contact: 'Anand M', designation: 'Director', gst: 'regular', locIdx: 0, street: '18 Avinashi Apparel Park' },
  { supplier_name: 'Raymond Formal Apparels Factory', group_code: 'GARMENT', contact_person: 'Sridhar Iyer', designation: 'Plant Manager', gst: 'regular', locIdx: 10, street: '75 Lower Parel Industrial Estate' },
  { supplier_name: 'Aurelia Ethnic Womenwear Units', group_code: 'GARMENT', contact_person: 'Kavitha Krishnan', secondary_contact: 'Priya N', designation: 'VP Supply', gst: 'regular', locIdx: 2, street: '14 Guindy Industrial Estate' },
  { supplier_name: 'Bengaluru Denim & Menswear Mill', group_code: 'GARMENT', contact_person: 'Raghavendra Rao', designation: 'Managing Director', gst: 'regular', locIdx: 9, street: '48 Peenya Apparel Zone' },
  { supplier_name: 'Hosur Ethnic Kids Apparel Unit', group_code: 'GARMENT', contact_person: 'Venkatesh Babu', designation: 'Owner', gst: 'regular', locIdx: 1, street: '101 SIPCOT Phase 2' },
  { supplier_name: 'Chennai Bridal Lehenga Atelier', group_code: 'GARMENT', contact_person: 'Nandhini Sekar', designation: 'Creative Director', gst: 'regular', locIdx: 2, street: '29 Cathedral Garden Road' },
  { supplier_name: 'Surat Anarkali Kurti Stitching Co', group_code: 'GARMENT', contact_person: 'Jignesh Desai', designation: 'Partner', gst: 'regular', locIdx: 7, street: '308 Sachin Apparel SEZ' },
  { supplier_name: 'Jaipur Block Print Garments Co', group_code: 'GARMENT', contact_person: 'Devendra Singh', designation: 'Director', gst: 'regular', locIdx: 11, street: '112 Sitapura Industrial Area' },
  { supplier_name: 'Tiruppur Hosiery & Innerwear Plant', group_code: 'GARMENT', contact_person: 'Saravanan R', secondary_contact: 'Gokul V', designation: 'Production Head', gst: 'regular', locIdx: 0, street: '77 Dharapuram Main Road' },
  { supplier_name: 'Erode Woven Formal Shirts Mill', group_code: 'GARMENT', contact_person: 'Senthilnathan P', designation: 'Proprietor', gst: 'regular', locIdx: 3, street: '33 Perundurai SIPCOT' },
  { supplier_name: 'Ahmedabad Casual Chinos Factory', group_code: 'GARMENT', contact_person: 'Bhavesh Patel', designation: 'Director', gst: 'regular', locIdx: 8, street: '21 Naroda Textile Park' },
  { supplier_name: 'Coimbatore Linen Blazers Unit', group_code: 'GARMENT', contact_person: 'Ashok Rajendran', designation: 'Managing Partner', gst: 'regular', locIdx: 1, street: '119 Pollachi Main Road' },

  // FABRIC (SUP-0029 .. SUP-0039)
  { supplier_name: 'Erode Grey & Bleached Cotton Mills', group_code: 'FABRIC', contact_person: 'Thangavelu M', secondary_contact: 'Dinesh K', designation: 'Mill Owner', gst: 'regular', locIdx: 3, street: '12 Cauvery Road' },
  { supplier_name: 'Coimbatore Chiffon & Georgette Works', group_code: 'FABRIC', contact_person: 'Balan V', designation: 'Director', gst: 'regular', locIdx: 1, street: '45 Oppanakara Street' },
  { supplier_name: 'Kanchipuram Mulberry Raw Silk Guild', group_code: 'FABRIC', contact_person: 'Loganathan S', designation: 'Secretary', gst: 'regular', locIdx: 4, street: '8 Silk Weaver Colony' },
  { supplier_name: 'Surat Rayon & Crepe Fabric Depot', group_code: 'FABRIC', contact_person: 'Manish Agarwal', designation: 'Proprietor', gst: 'regular', locIdx: 7, street: '209 Sahara Darwaja' },
  { supplier_name: 'Salem Organic Linen Looms', group_code: 'FABRIC', contact_person: 'Rajkumar N', designation: 'Owner', gst: 'regular', locIdx: 5, street: '61 Ammapet Main Road' },
  { supplier_name: 'Bengaluru Silk & Velvet Mills', group_code: 'FABRIC', contact_person: 'Harish Gowda', designation: 'Director', gst: 'regular', locIdx: 9, street: '83 Magadi Road' },
  { supplier_name: 'Mumbai Poplin & Twill Suitings', group_code: 'FABRIC', contact_person: 'Farhan Merchant', designation: 'Partner', gst: 'regular', locIdx: 10, street: '19 Kalbadevi Market' },
  { supplier_name: 'Madurai Organza & Tissue Mills', group_code: 'FABRIC', contact_person: 'Karthikeyan P', designation: 'Owner', gst: 'regular', locIdx: 6, street: '94 Vilakkuthoon Street' },
  { supplier_name: 'Ahmedabad Poplin Shirting Mills', group_code: 'FABRIC', contact_person: 'Nilesh Mehta', designation: 'Sales Director', gst: 'regular', locIdx: 8, street: '55 Maskati Cloth Market' },
  { supplier_name: 'Jaipur Mulmul & Cambric Dyeing House', group_code: 'FABRIC', contact_person: 'Rakesh Sharma', designation: 'Proprietor', gst: 'composition', credit_limit: 120000, locIdx: 11, street: '47 Sanganer Print Estate' },
  { supplier_name: 'Tiruppur Single Jersey Knit Fabrics', group_code: 'FABRIC', contact_person: 'Pradeep Manickam', designation: 'Managing Partner', gst: 'regular', locIdx: 0, street: '150 Kangeyam Road' },

  // ACCESSORY (SUP-0040 .. SUP-0050)
  { supplier_name: 'Metro Footwear Regional Distributors', group_code: 'ACCESSORY', contact_person: 'Imran Qureshi', secondary_contact: 'Saddam A', designation: 'Regional Head', gst: 'regular', locIdx: 10, street: '28 Nagdevi Cross Lane' },
  { supplier_name: 'Chennai Zari Lace & Tassel Works', group_code: 'ACCESSORY', contact_person: 'Raghavan M', supplier_type: 'individual', designation: 'Proprietor', gst: 'unregistered', locIdx: 2, street: '14 Mint Street, Sowcarpet' },
  { supplier_name: 'Surat Embroidery Beads & Stones Co', group_code: 'ACCESSORY', contact_person: 'Pankaj Soni', designation: 'Owner', gst: 'composition', locIdx: 7, street: '76 Gopipura Lace Market' },
  { supplier_name: 'Coimbatore Apparel Packaging & Boxes', group_code: 'ACCESSORY', contact_person: 'Naveen Chandar', designation: 'Manager', gst: 'regular', locIdx: 1, street: '81 Ganapathy Industrial Area' },
  { supplier_name: 'Tiruppur Woven Labels & Hangtags', group_code: 'ACCESSORY', contact_person: 'Yogesh Thangaraj', designation: 'Proprietor', gst: 'regular', locIdx: 0, street: '63 PN Road' },
  { supplier_name: 'Erode Pearl Buttons & Zippers Co', group_code: 'ACCESSORY', contact_person: 'Gokul Krishnan', designation: 'Partner', gst: 'unregistered', supplier_type: 'individual', locIdx: 3, street: '22 Park Road Market' },
  { supplier_name: 'Bengaluru Fashion Jewellery & Bangles', group_code: 'ACCESSORY', contact_person: 'Anitha Sundaram', designation: 'Director', gst: 'regular', locIdx: 9, street: '39 Avenue Road' },
  { supplier_name: 'Madurai Wedding Stole & Borders Craft', group_code: 'ACCESSORY', contact_person: 'Bhavani Shankar', supplier_type: 'individual', designation: 'Artisan Lead', gst: 'unregistered', locIdx: 6, street: '11 Chithirai Street' },
  { supplier_name: 'Salem Non-Woven Carry Bags Supply', group_code: 'ACCESSORY', contact_person: 'Dinesh Babu', designation: 'Owner', gst: 'regular', locIdx: 5, street: '90 Omalur Main Road' },
  { supplier_name: 'Mumbai Display Mannequins & Hangers', group_code: 'ACCESSORY', contact_person: 'Sameer Desai', designation: 'Sales Manager', gst: 'regular', status: 'inactive', locIdx: 10, street: '64 Masjid Bunder' },
  { supplier_name: 'Old Zari Trimmings Syndicate', group_code: 'ACCESSORY', contact_person: 'Mohan Lal', designation: 'Proprietor', gst: 'unregistered', status: 'blocked', credit_limit: 0, credit_days: 0, locIdx: 11, street: '12 Kinari Bazaar' },
];

const PAN_LAST_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GROUP_DEFAULTS_MAP = REALISTIC_SUPPLIER_GROUPS.reduce((acc, grp) => {
  acc[grp.group_code] = grp;
  return acc;
}, {});

const buildAdditionalSuppliers = () => {
  return ADDITIONAL_SUPPLIER_SPECS.map((spec, index) => {
    const seqNum = index + 5; // 5 .. 50
    const supplierCode = `SUP-${String(seqNum).padStart(4, '0')}`;
    const loc = LOCATION_CATALOG[spec.locIdx % LOCATION_CATALOG.length];
    const bankTpl = BANK_TEMPLATES[index % BANK_TEMPLATES.length];
    const groupDefaults = GROUP_DEFAULTS_MAP[spec.group_code] || GROUP_DEFAULTS_MAP.TEXTILE;

    const phone = `98451${String(seqNum).padStart(5, '0')}`;
    const secondaryPhone = spec.secondary_contact ? `98452${String(seqNum).padStart(5, '0')}` : null;
    const emailSlug = spec.supplier_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 32);

    const hasTaxId = spec.gst === 'regular' || spec.gst === 'composition';
    const panLetter = PAN_LAST_LETTERS[(seqNum - 1) % PAN_LAST_LETTERS.length];
    const panPrefixMap = {
      TEXTILE: 'AABCT',
      GARMENT: 'AABCG',
      FABRIC: 'AABCF',
      ACCESSORY: 'AABCA',
    };
    const panNumber = hasTaxId
      ? `${panPrefixMap[spec.group_code] || 'AABCS'}${String(1000 + seqNum)}${panLetter}`
      : null;
    const gstin = hasTaxId ? `${loc.state_code}${panNumber}1Z5` : null;

    const supplierType = spec.supplier_type || 'business';
    const creditLimit =
      spec.credit_limit !== undefined ? spec.credit_limit : groupDefaults.default_credit_limit;
    const creditDays =
      spec.credit_days !== undefined ? spec.credit_days : groupDefaults.default_credit_days;
    const openingBalance = seqNum <= 15 ? (seqNum % 4 + 1) * 5000 : 0.0;
    const openingBalanceType = seqNum % 5 === 0 ? 'advance' : 'payable';

    const addresses =
      supplierType === 'business'
        ? [
            {
              address_type: 'office',
              address_name: 'Head Office & Billing',
              contact_person: spec.contact_person,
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
              address_type: 'warehouse',
              address_name: `${loc.city} Dispatch Warehouse`,
              contact_person: spec.secondary_contact || spec.contact_person,
              phone: secondaryPhone || phone,
              address_line1: `Godown Block B, ${spec.street}`,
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
              address_name: 'Workshop & Billing',
              contact_person: spec.contact_person,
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

    const contacts = [
      {
        contact_name: spec.contact_person,
        designation: spec.designation || 'Owner',
        phone,
        email: `${emailSlug}@pooja-vendors.in`,
        is_primary: true,
      },
      ...(spec.secondary_contact
        ? [
            {
              contact_name: spec.secondary_contact,
              designation: 'Sales & Dispatch Coordinator',
              phone: secondaryPhone,
              email: `dispatch.${emailSlug}@pooja-vendors.in`,
              is_primary: false,
            },
          ]
        : []),
    ];

    const bank_accounts =
      spec.status === 'blocked'
        ? []
        : [
            {
              bank_name: bankTpl.bank_name,
              branch_name: `${loc.city} ${bankTpl.branch_name}`,
              account_holder_name: spec.supplier_name,
              account_number: `409900${String(seqNum).padStart(6, '0')}`,
              account_type: supplierType === 'individual' ? 'savings' : 'current',
              ifsc_code: bankTpl.ifsc_code,
              upi_id: `${supplierCode.toLowerCase()}@${bankTpl.upi_handle}`,
              is_primary: true,
            },
          ];

    const documents = hasTaxId
      ? [
          {
            document_type: 'gst',
            document_number: gstin,
            file_name: `${supplierCode.toLowerCase()}-gst-cert.pdf`,
            file_key: `suppliers/samples/${supplierCode.toLowerCase()}/gst-cert.pdf`,
            file_url: `/uploads/suppliers/samples/${supplierCode.toLowerCase()}/gst-cert.pdf`,
            mime_type: 'application/pdf',
            file_size: 145000 + seqNum * 512,
            expiry_date: null,
          },
        ]
      : [];

    return {
      supplier_code: supplierCode,
      group_code: spec.group_code,
      supplier_type: supplierType,
      supplier_name: spec.supplier_name,
      display_name: spec.supplier_name,
      contact_person: spec.contact_person,
      phone,
      alternate_phone: secondaryPhone,
      email: `${emailSlug}@pooja-vendors.in`,
      website: supplierType === 'business' ? `https://${emailSlug.replace(/\./g, '')}.in` : null,
      gst_registration_type: spec.gst,
      gstin,
      pan_number: panNumber,
      credit_limit: creditLimit,
      credit_days: creditDays,
      opening_balance: openingBalance,
      opening_balance_type: openingBalanceType,
      notes: `${groupDefaults.group_name} (${loc.city}, ${loc.state})`,
      status: spec.status || 'active',
      addresses,
      contacts,
      bank_accounts,
      documents,
    };
  });
};

export const REALISTIC_SUPPLIERS = [...CORE_SHOWCASE_SUPPLIERS, ...buildAdditionalSuppliers()];

/**
 * Sample Accounts Payable Ledger Entries across multiple suppliers:
 * SUP-0001 follows Credit - Debit formula:
 *   Opening payable 10,000 + Purchase 25,000 - Payment 15,000 - Return 5,000 = 15,000 payable.
 * SUP-0002 demonstrates opening advance (-10,000 payable balance).
 */
export const REALISTIC_SUPPLIER_LEDGER_ENTRIES = [
  {
    supplier_code: 'SUP-0001',
    transaction_no: 'ST-00001',
    transaction_date: '2026-12-01',
    transaction_type: 'opening_balance',
    reference_type: 'opening',
    reference_no: 'OB-2026-01',
    debit_amount: 0.0,
    credit_amount: 10000.0,
    description: 'Opening payable brought forward for Sri Lakshmi Textile Traders',
  },
  {
    supplier_code: 'SUP-0001',
    transaction_no: 'ST-00002',
    transaction_date: '2026-12-03',
    transaction_type: 'purchase',
    reference_type: 'purchase_invoice',
    reference_no: 'PI-2026-001',
    debit_amount: 0.0,
    credit_amount: 25000.0,
    description: 'Cotton & silk textile wholesale invoice PI-2026-001',
  },
  {
    supplier_code: 'SUP-0001',
    transaction_no: 'ST-00003',
    transaction_date: '2026-12-06',
    transaction_type: 'payment',
    reference_type: 'bank_transfer',
    reference_no: 'NEFT-901201',
    debit_amount: 15000.0,
    credit_amount: 0.0,
    description: 'NEFT payment against PI-2026-001',
  },
  {
    supplier_code: 'SUP-0001',
    transaction_no: 'ST-00004',
    transaction_date: '2026-12-08',
    transaction_type: 'purchase_return',
    reference_type: 'purchase_return',
    reference_no: 'PR-2026-001',
    debit_amount: 5000.0,
    credit_amount: 0.0,
    description: 'Damaged textile lot return against PI-2026-001',
  },
  {
    supplier_code: 'SUP-0002',
    transaction_no: 'ST-00005',
    transaction_date: '2026-12-02',
    transaction_type: 'opening_balance',
    reference_type: 'opening',
    reference_no: 'OB-ADV-02',
    debit_amount: 10000.0,
    credit_amount: 0.0,
    description: 'Opening advance paid to Kovai Garments Manufacturing',
  },
  {
    supplier_code: 'SUP-0002',
    transaction_no: 'ST-00006',
    transaction_date: '2026-12-04',
    transaction_type: 'purchase',
    reference_type: 'purchase_invoice',
    reference_no: 'PI-2026-002',
    debit_amount: 0.0,
    credit_amount: 45000.0,
    description: 'Kovai readymade shirts & kurtis batch PI-2026-002',
  },
  {
    supplier_code: 'SUP-0002',
    transaction_no: 'ST-00007',
    transaction_date: '2026-12-07',
    transaction_type: 'payment',
    reference_type: 'bank_transfer',
    reference_no: 'RTGS-554411',
    debit_amount: 20000.0,
    credit_amount: 0.0,
    description: 'RTGS part settlement to Kovai Garments Manufacturing',
  },
  {
    supplier_code: 'SUP-0003',
    transaction_no: 'ST-00008',
    transaction_date: '2026-12-03',
    transaction_type: 'opening_balance',
    reference_type: 'opening',
    reference_no: 'OB-2026-03',
    debit_amount: 0.0,
    credit_amount: 18000.0,
    description: 'Opening payable for Chennai Silk and Cotton House',
  },
  {
    supplier_code: 'SUP-0003',
    transaction_no: 'ST-00009',
    transaction_date: '2026-12-05',
    transaction_type: 'purchase',
    reference_type: 'purchase_invoice',
    reference_no: 'PI-2026-003',
    debit_amount: 0.0,
    credit_amount: 32000.0,
    description: 'Pure silk & cotton fabric rolls PI-2026-003',
  },
  {
    supplier_code: 'SUP-0004',
    transaction_no: 'ST-00010',
    transaction_date: '2026-12-04',
    transaction_type: 'opening_balance',
    reference_type: 'opening',
    reference_no: 'OB-2026-04',
    debit_amount: 0.0,
    credit_amount: 5000.0,
    description: 'Opening payable for Fashion Accessories Depot',
  },
  {
    supplier_code: 'SUP-0004',
    transaction_no: 'ST-00011',
    transaction_date: '2026-12-06',
    transaction_type: 'purchase',
    reference_type: 'purchase_invoice',
    reference_no: 'PI-2026-004',
    debit_amount: 0.0,
    credit_amount: 12000.0,
    description: 'Trimmings, buttons, and display hangers PI-2026-004',
  },
  {
    supplier_code: 'SUP-0004',
    transaction_no: 'ST-00012',
    transaction_date: '2026-12-09',
    transaction_type: 'payment',
    reference_type: 'upi',
    reference_no: 'UPI-77441100',
    debit_amount: 7000.0,
    credit_amount: 0.0,
    description: 'UPI payment against PI-2026-004',
  },
  {
    supplier_code: 'SUP-0005',
    transaction_no: 'ST-00013',
    transaction_date: '2026-12-05',
    transaction_type: 'purchase',
    reference_type: 'purchase_invoice',
    reference_no: 'PI-2026-005',
    debit_amount: 0.0,
    credit_amount: 60000.0,
    description: 'Kanchipuram bridal silk sarees wholesale PI-2026-005',
  },
  {
    supplier_code: 'SUP-0005',
    transaction_no: 'ST-00014',
    transaction_date: '2026-12-08',
    transaction_type: 'debit_note',
    reference_type: 'debit_note',
    reference_no: 'DN-2026-001',
    debit_amount: 3500.0,
    credit_amount: 0.0,
    description: 'Shortage claim debit note against PI-2026-005',
  },
  {
    supplier_code: 'SUP-0006',
    transaction_no: 'ST-00015',
    transaction_date: '2026-12-06',
    transaction_type: 'purchase',
    reference_type: 'purchase_invoice',
    reference_no: 'PI-2026-006',
    debit_amount: 0.0,
    credit_amount: 38000.0,
    description: 'Surat festive synthetic sarees invoice PI-2026-006',
  },
  {
    supplier_code: 'SUP-0006',
    transaction_no: 'ST-00016',
    transaction_date: '2026-12-09',
    transaction_type: 'credit_note',
    reference_type: 'credit_note',
    reference_no: 'CN-2026-001',
    debit_amount: 0.0,
    credit_amount: 1500.0,
    description: 'Freight charge adjustment credit note from Surat supplier',
  },
];

export const seedSuppliers = async (optionsOrPool = null) => {
  const isOptionsObj =
    optionsOrPool &&
    typeof optionsOrPool === 'object' &&
    typeof optionsOrPool.connect !== 'function';
  const companyId = isOptionsObj ? optionsOrPool.companyId || optionsOrPool.company_id || null : null;
  const injectedPool = isOptionsObj ? optionsOrPool.pool || null : optionsOrPool;

  const pool = injectedPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool is not initialized for supplier seeding');
  }

  const client = await pool.connect();

  let totalGroupsSeeded = 0;
  let totalSuppliersSeeded = 0;
  let totalAddressesSeeded = 0;
  let totalContactsSeeded = 0;
  let totalBankAccountsSeeded = 0;
  let totalDocumentsSeeded = 0;
  let totalTransactionsSeeded = 0;

  try {
    await client.query('BEGIN');

    let targetCompanies = [];
    if (companyId) {
      const compRes = await client.query(
        'SELECT id, company_name FROM companies WHERE id = $1',
        [companyId]
      );
      targetCompanies = compRes.rows;
    } else {
      const companiesRes = await client.query('SELECT id, company_name FROM companies ORDER BY id ASC');
      targetCompanies = companiesRes.rows;
    }

    if (targetCompanies.length === 0) {
      console.log('⚠️  [SEEDER:SUPPLIERS] No companies found in DB. Skipping supplier seeding.');
      await client.query('COMMIT');
      return {
        totalCompanies: 0,
        totalGroupsSeeded,
        totalSuppliersSeeded,
        totalAddressesSeeded,
        totalContactsSeeded,
        totalBankAccountsSeeded,
        totalDocumentsSeeded,
        totalTransactionsSeeded,
      };
    }

    for (const company of targetCompanies) {
      const cId = Number(company.id);

      const branchRes = await client.query(
        `SELECT id FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC LIMIT 1`,
        [cId]
      );
      const defaultBranchId = branchRes.rows[0]?.id ? Number(branchRes.rows[0].id) : null;

      // 1. Seed Supplier Groups (TEXTILE, GARMENT, FABRIC, ACCESSORY)
      const groupIdByCode = new Map();
      for (const grp of REALISTIC_SUPPLIER_GROUPS) {
        const res = await client.query(
          `
            INSERT INTO supplier_groups (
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

      // 2. Seed All 50 Suppliers, Addresses, Contacts, Bank Accounts, and Documents
      const supplierIdByCode = new Map();
      for (const sup of REALISTIC_SUPPLIERS) {
        const groupId = groupIdByCode.get(sup.group_code) || null;
        const supRes = await client.query(
          `
            INSERT INTO suppliers (
              company_id, supplier_group_id, supplier_code, supplier_type,
              supplier_name, display_name, contact_person, phone, alternate_phone,
              email, website, gst_registration_type, gstin, pan_number,
              credit_limit, credit_days, opening_balance, opening_balance_type,
              notes, status
            ) VALUES (
              $1, $2, $3, $4,
              $5, $6, $7, $8, $9,
              $10, $11, $12, $13, $14,
              $15, $16, $17, $18,
              $19, $20
            )
            ON CONFLICT (company_id, supplier_code)
            DO UPDATE SET
              supplier_group_id = EXCLUDED.supplier_group_id,
              supplier_name = EXCLUDED.supplier_name,
              display_name = EXCLUDED.display_name,
              contact_person = EXCLUDED.contact_person,
              phone = EXCLUDED.phone,
              gst_registration_type = EXCLUDED.gst_registration_type,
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
            sup.supplier_code,
            sup.supplier_type,
            sup.supplier_name,
            sup.display_name,
            sup.contact_person,
            sup.phone,
            sup.alternate_phone,
            sup.email,
            sup.website,
            sup.gst_registration_type,
            sup.gstin,
            sup.pan_number,
            sup.credit_limit,
            sup.credit_days,
            sup.opening_balance,
            sup.opening_balance_type,
            sup.notes,
            sup.status,
          ]
        );
        const supplierId = Number(supRes.rows[0].id);
        supplierIdByCode.set(sup.supplier_code, supplierId);
        totalSuppliersSeeded++;

        // Addresses
        const existingAddr = await client.query(
          `SELECT 1 FROM supplier_addresses WHERE company_id = $1 AND supplier_id = $2 LIMIT 1`,
          [cId, supplierId]
        );
        if (existingAddr.rowCount === 0 && Array.isArray(sup.addresses)) {
          for (const addr of sup.addresses) {
            await client.query(
              `
                INSERT INTO supplier_addresses (
                  company_id, supplier_id, address_type, address_name,
                  contact_person, phone, address_line1, city, district,
                  state, state_code, postal_code, country,
                  is_default_billing, is_default_shipping
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
              `,
              [
                cId,
                supplierId,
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
        if (Array.isArray(sup.contacts) && sup.contacts.length > 0) {
          const existingContacts = await client.query(
            `SELECT 1 FROM supplier_contacts WHERE company_id = $1 AND supplier_id = $2 LIMIT 1`,
            [cId, supplierId]
          );
          if (existingContacts.rowCount === 0) {
            for (const contact of sup.contacts) {
              await client.query(
                `
                  INSERT INTO supplier_contacts (
                    company_id, supplier_id, contact_name, designation,
                    phone, email, is_primary, is_active
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
                `,
                [
                  cId,
                  supplierId,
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

        // Bank Accounts
        if (Array.isArray(sup.bank_accounts) && sup.bank_accounts.length > 0) {
          const existingBanks = await client.query(
            `SELECT 1 FROM supplier_bank_accounts WHERE company_id = $1 AND supplier_id = $2 LIMIT 1`,
            [cId, supplierId]
          );
          if (existingBanks.rowCount === 0) {
            for (const bank of sup.bank_accounts) {
              await client.query(
                `
                  INSERT INTO supplier_bank_accounts (
                    company_id, supplier_id, bank_name, branch_name,
                    account_holder_name, account_number, account_type,
                    ifsc_code, upi_id, is_primary, is_active
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)
                `,
                [
                  cId,
                  supplierId,
                  bank.bank_name,
                  bank.branch_name,
                  bank.account_holder_name,
                  bank.account_number,
                  bank.account_type,
                  bank.ifsc_code,
                  bank.upi_id,
                  bank.is_primary,
                ]
              );
              totalBankAccountsSeeded++;
            }
          }
        }

        // Documents
        if (Array.isArray(sup.documents) && sup.documents.length > 0) {
          const existingDocs = await client.query(
            `SELECT 1 FROM supplier_documents WHERE company_id = $1 AND supplier_id = $2 LIMIT 1`,
            [cId, supplierId]
          );
          if (existingDocs.rowCount === 0) {
            for (const doc of sup.documents) {
              await client.query(
                `
                  INSERT INTO supplier_documents (
                    company_id, supplier_id, document_type, document_number,
                    file_name, file_key, file_url, mime_type, file_size, expiry_date
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                `,
                [
                  cId,
                  supplierId,
                  doc.document_type,
                  doc.document_number,
                  doc.file_name,
                  doc.file_key,
                  doc.file_url,
                  doc.mime_type,
                  doc.file_size,
                  doc.expiry_date,
                ]
              );
              totalDocumentsSeeded++;
            }
          }
        }
      }

      // 3. Seed Accounts Payable Ledger Transactions (requires defaultBranchId)
      if (defaultBranchId) {
        for (const tx of REALISTIC_SUPPLIER_LEDGER_ENTRIES) {
          const supplierId = supplierIdByCode.get(tx.supplier_code);
          if (!supplierId) continue;

          await client.query(
            `
              INSERT INTO supplier_transactions (
                company_id, branch_id, supplier_id,
                transaction_no, transaction_date, transaction_type,
                reference_type, reference_no,
                debit_amount, credit_amount, description
              ) VALUES ($1, $2, $3, $4, $5::DATE, $6, $7, $8, $9, $10, $11)
              ON CONFLICT (company_id, branch_id, transaction_no) DO NOTHING
            `,
            [
              cId,
              defaultBranchId,
              supplierId,
              tx.transaction_no,
              tx.transaction_date,
              tx.transaction_type,
              tx.reference_type,
              tx.reference_no,
              tx.debit_amount,
              tx.credit_amount,
              tx.description,
            ]
          );
          totalTransactionsSeeded++;
        }
      }
    }

    await client.query('COMMIT');

    console.log(
      `\n🎉 [SEEDER:SUPPLIERS] Seeding Completed! (${totalSuppliersSeeded} suppliers across ${targetCompanies.length} company/companies)`
    );

    return {
      totalCompanies: targetCompanies.length,
      totalGroupsSeeded,
      totalSuppliersSeeded,
      totalAddressesSeeded,
      totalContactsSeeded,
      totalBankAccountsSeeded,
      totalDocumentsSeeded,
      totalTransactionsSeeded,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding suppliers:', error.message);
    throw error;
  } finally {
    client.release();
  }
};

// Standalone execution support
if (process.argv[1] && process.argv[1].endsWith('supplier.seeder.js')) {
  import('dotenv').then((dotenv) => {
    dotenv.default.config();
    import('../connection.js').then(async ({ connectDatabase }) => {
      try {
        await connectDatabase();
        const stats = await seedSuppliers();
        console.log('\n✅ [SEEDER:SUPPLIERS] Standalone supplier seeding complete:');
        console.log(`   - Supplier Groups   : ${stats.totalGroupsSeeded}`);
        console.log(`   - Suppliers         : ${stats.totalSuppliersSeeded}`);
        console.log(`   - Addresses         : ${stats.totalAddressesSeeded}`);
        console.log(`   - Contacts          : ${stats.totalContactsSeeded}`);
        console.log(`   - Bank Accounts     : ${stats.totalBankAccountsSeeded}`);
        console.log(`   - Documents         : ${stats.totalDocumentsSeeded}`);
        console.log(`   - Ledger Txns       : ${stats.totalTransactionsSeeded}`);
        process.exit(0);
      } catch (err) {
        console.error('❌ [SEEDER:SUPPLIERS] Standalone seeding failed:', err.message);
        process.exit(1);
      }
    });
  });
}

export default {
  REALISTIC_SUPPLIER_GROUPS,
  REALISTIC_SUPPLIERS,
  REALISTIC_SUPPLIER_LEDGER_ENTRIES,
  seedSuppliers,
};
