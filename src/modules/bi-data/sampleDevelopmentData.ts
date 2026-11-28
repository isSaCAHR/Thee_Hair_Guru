import {
  CANONICAL_VALUES,
  EXPENSE_COLUMNS,
  INCOME_COLUMNS,
} from './dataDictionary';
import { toIsoDate } from './dateFilterUtils';

/**
 * Deterministic PRNG so sample development data stays consistent across reloads.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function pickWeighted<T>(rand: () => number, items: ReadonlyArray<{ value: T; weight: number }>): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let threshold = rand() * total;
  for (const item of items) {
    threshold -= item.weight;
    if (threshold <= 0) return item.value;
  }
  return items[items.length - 1].value;
}

const SALON_CLIENTS = [
  { name: 'Aline Uwimana', phone: '0788101122' },
  { name: 'Claudine Mukamana', phone: '0788234511' },
  { name: 'Diane Ingabire', phone: '0783412099' },
  { name: 'Chantal Umutoni', phone: '0788556712' },
  { name: 'Sandrine Uwase', phone: '0789123401' },
  { name: 'Grace Mukeshimana', phone: '0782345611' },
  { name: 'Nadine Iradukunda', phone: '0788776612' },
  { name: 'Clarisse Nyirahabimana', phone: '0784512388' },
  { name: 'Josiane Tuyishime', phone: '0788901234' },
  { name: 'Solange Nyiramana', phone: '0785412233' },
  { name: 'Fabiola Ishimwe', phone: '0788332199' },
  { name: 'Monique Umutesi', phone: '0786789012' },
  { name: 'Ange Mugisha', phone: '0788119988' },
  { name: 'Belise Uwera', phone: '0783214567' },
  { name: 'Divine Niyonsaba', phone: '0788445566' },
  { name: 'Sonia Uwitonze', phone: '0789887766' },
  { name: 'Ornella Kayitesi', phone: '0782998877' },
  { name: 'Vanessa Mutesi', phone: '0788665544' },
  { name: 'Kevine Mukantwari', phone: '0784321987' },
  { name: 'Gisele Mukarugwiza', phone: '0788223344' },
  { name: 'Raissa Uwineza', phone: '0785112233' },
  { name: 'Carine Mukamurenzi', phone: '0788990011' },
  { name: 'Lydia Uwizeye', phone: '0786123456' },
  { name: 'Yvette Mukandoli', phone: '0788765432' },
];

const SCHOOL_STUDENTS = [
  'Keza Aline',
  'Mutesi Brenda',
  'Uwineza Clarisse',
  'Ishimwe Sandrine',
  'Uwera Nadine',
  'Mukamana Joy',
  'Niyonsaba Ange',
  'Kayitesi Sonia',
];

const STAFF_MEMBERS = [
  'Aurore Mukasine',
  'Chantal Nyiransengimana',
  'Patrick Habimana',
  'Beatrice Uwamariya',
  'Solvie Uwimana',
];

const BRAID_STYLES = [
  'Knotless Box Braids',
  'Cornrows & Feed-In Braids',
  'Passion Twists',
  'Goddess Locs',
  'Boho Braids',
  'Stitch Cornrows',
];

const TREATMENT_DETAILS = [
  'Deep Protein & Steam Treatment',
  'Scalp Detox & Hydration Therapy',
  'Relaxer Retouch & Conditioning',
  'Hot Oil Restructuring Mask',
];

const OTHER_SALON_DETAILS = [
  'Wig Installation & Styling',
  'Bridal Updo Styling',
  'Silk Press & Trim',
];

const HAIR_PRODUCTS = [
  { name: 'Shea Moisture Leave-In Conditioner', unitRwf: 14000 },
  { name: 'Organic Castor & Rosemary Scalp Oil', unitRwf: 10000 },
  { name: 'Sulfate-Free Cleansing Shampoo', unitRwf: 12000 },
  { name: 'Edge Control Styling Gel', unitRwf: 7000 },
];

const HAIR_ACCESSORIES = [
  { name: 'Satin Bonnet & Scrunchie Set', unitRwf: 8000 },
  { name: 'Gold Hair Cuffs & Braiding Beads Pack', unitRwf: 5000 },
  { name: 'Detangling Brush & Section Clips Kit', unitRwf: 9000 },
];

const PAYMENT_METHODS = [
  { value: 'MTN MoMo', weight: 48 },
  { value: 'Cash', weight: 28 },
  { value: 'Airtel Money', weight: 12 },
  { value: 'Bank Transfer', weight: 12 },
];

const PAYMENT_TYPES = [
  { value: 'Full Payment', weight: 78 },
  { value: 'Deposit', weight: 12 },
  { value: 'Balance Payment', weight: 10 },
];

const FIXED_EXPENSES: ReadonlyArray<{
  fixedCategory: string;
  paidFor: string;
  department: string;
  amountRwf: number;
  recipient: string;
}> = [
  {
    fixedCategory: 'Rent',
    paidFor: 'Monthly salon & academy studio rent',
    department: 'Both Salon and School',
    amountRwf: 520000,
    recipient: 'Kigali Commercial Properties Ltd',
  },
  {
    fixedCategory: 'Utilities (Electricity, Water & Internet)',
    paidFor: 'Monthly EUCL power, WASAC water and fiber internet',
    department: 'Both Salon and School',
    amountRwf: 85000,
    recipient: 'EUCL / WASAC / Liquid Telecom',
  },
  {
    fixedCategory: 'Staff Salaries',
    paidFor: 'Monthly base salaries for salon and school staff',
    department: 'Salon Work',
    amountRwf: 650000,
    recipient: 'THEE HAIR GURU Staff Payroll',
  },
];

const OTHER_EXPENSE_TEMPLATES: ReadonlyArray<{
  category: string;
  purchased: string;
  productsPurchased: string;
  qtyRange: [number, number] | null;
  department: string;
  recipients: readonly string[];
  minRwf: number;
  maxRwf: number;
  weight: number;
}> = [
  {
    category: 'Hair Supplies & Inventory',
    purchased: 'Braiding extensions, hair oils, and salon consumables',
    productsPurchased: 'Expression Braiding Hair & Conditioning Oils',
    qtyRange: [4, 18],
    department: 'Salon Work',
    recipients: ['Kigali Beauty Wholesale', 'Nyarugenge Hair Supply'],
    minRwf: 30000,
    maxRwf: 130000,
    weight: 34,
  },
  {
    category: 'School Training Supplies',
    purchased: 'Mannequin heads, practice braids, and printed manuals',
    productsPurchased: 'Practice Mannequin Heads & Training Kits',
    qtyRange: [2, 8],
    department: 'School Work',
    recipients: ['Rwanda Salon Academy Supply', 'Kigali Print Ltd'],
    minRwf: 25000,
    maxRwf: 90000,
    weight: 18,
  },
  {
    category: 'Equipment & Maintenance',
    purchased: 'Steamer repair, dryer servicing, and wash basin parts',
    productsPurchased: '',
    qtyRange: null,
    department: 'Salon Work',
    recipients: ['Kigali Electrical Repairs', 'Kimironko Hardware'],
    minRwf: 15000,
    maxRwf: 65000,
    weight: 14,
  },
  {
    category: 'Marketing & Promotion',
    purchased: 'Instagram and TikTok local salon promotion',
    productsPurchased: '',
    qtyRange: null,
    department: 'Both Salon and School',
    recipients: ['Meta Ads Kigali', 'Creative Studio RW'],
    minRwf: 18000,
    maxRwf: 55000,
    weight: 14,
  },
  {
    category: 'Cleaning & Hospitality',
    purchased: 'Disinfectants, detergent, and client refreshments',
    productsPurchased: 'Sanitizers & Detergent Packs',
    qtyRange: [2, 6],
    department: 'Both Salon and School',
    recipients: ['Simba Supermarket Kigali', 'Local Hygiene Supply'],
    minRwf: 8000,
    maxRwf: 26000,
    weight: 20,
  },
];

const ALLOWANCE_PURPOSES = [
  'Transport Allowance (Home Service)',
  'Staff Meal Allowance',
  'Weekend Overtime Allowance',
  'Airtime & Client Communication Allowance',
];

function roundToThousand(val: number): number {
  return Math.max(1000, Math.round(val / 1000) * 1000);
}

/**
 * Generates deterministic, verbatim-header sample rows for `Income_Data` and `Expesence_Data`
 * using every exact column name in the official Master Google Spreadsheet data dictionary
 * (including `" Fixed Expense Category"` with its leading space, independent TRUE/FALSE
 * service indicators with realistic multi-service transactions, and Staff Allowances).
 */
export function buildSampleRawWorksheetRows(referenceDate: Date = new Date()): {
  rawIncomeRows: Record<string, string>[];
  rawExpenseRows: Record<string, string>[];
} {
  const rand = createSeededRandom(20260419);
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const totalDays = 395;
  const rawIncomeRows: Record<string, string>[] = [];
  const rawExpenseRows: Record<string, string>[] = [];
  const seenCustomers = new Set<string>();

  let incCounter = 1001;
  let expCounter = 2001;

  for (let offset = totalDays - 1; offset >= 0; offset--) {
    const dayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const isoDate = toIsoDate(dayDate);
    const dayOfWeek = dayDate.getDay();
    const dayOfMonth = dayDate.getDate();

    const growthMultiplier = 0.9 + ((totalDays - offset) / totalDays) * 0.22;

    const baseEntries =
      offset <= 2
        ? 4 + Math.floor(rand() * 3)
        : dayOfWeek === 6
          ? 5 + Math.floor(rand() * 3)
          : dayOfWeek === 5
            ? 4 + Math.floor(rand() * 2)
            : dayOfWeek === 0
              ? 1 + Math.floor(rand() * 2)
              : 2 + Math.floor(rand() * 3);

    const dailyIncomeCount = Math.max(1, baseEntries);

    for (let i = 0; i < dailyIncomeCount; i++) {
      const submissionId = `SAMPLE-INC-${incCounter++}`;
      const respondentId = `RESP-${10000 + incCounter}`;
      const hour = String(9 + Math.floor(rand() * 9)).padStart(2, '0');
      const minute = String(Math.floor(rand() * 60)).padStart(2, '0');
      const submittedAt = `${isoDate} ${hour}:${minute}:00`;

      const isSchool = rand() < 0.13;
      const businessActivity = isSchool
        ? CANONICAL_VALUES.BUSINESS_ACTIVITY_SCHOOL
        : CANONICAL_VALUES.BUSINESS_ACTIVITY_SALON;

      let customerName = '';
      let customerPhone = '';
      let customerType = '';
      let studentName = '';

      let indBraiding = false;
      let indWashing = false;
      let indTreatment = false;
      let indProducts = false;
      let indAccessories = false;
      let indOther = false;

      let braidType = '';
      let serviceLocation = '';
      let treatmentDetails = '';
      let productAccessoryName = '';
      let quantitySold = '';
      let amountRwf = 0;

      if (isSchool) {
        // Realistically, ~85% of school rows have a Student Name and ~15% leave it blank
        const hasNamedStudent = rand() < 0.85;
        studentName = hasNamedStudent
          ? SCHOOL_STUDENTS[Math.floor(rand() * SCHOOL_STUDENTS.length)]
          : '';
        // School tuition payment
        amountRwf = roundToThousand((45000 + rand() * 95000) * growthMultiplier);
      } else {
        // Salon Work customer selection
        // Realistically ~5% of quick salon/retail walk-ins do not leave a phone number or name
        const isAnonymousWalkIn = rand() < 0.05;
        if (isAnonymousWalkIn) {
          customerName = '';
          customerPhone = '';
          customerType = CANONICAL_VALUES.CUSTOMER_TYPE_NEW;
        } else {
          const client = SALON_CLIENTS[Math.floor(rand() * SALON_CLIENTS.length)];
          const isRepeat = seenCustomers.has(client.phone) && rand() < 0.72;
          customerName = client.name;
          // Exercise realistic Rwanda phone entry variations (+250 7XX XXX XXX vs 07XXXXXXXX)
          const phoneFormatRoll = rand();
          customerPhone =
            phoneFormatRoll < 0.2
              ? `+250 ${client.phone.slice(1, 4)} ${client.phone.slice(4, 7)} ${client.phone.slice(7)}`
              : phoneFormatRoll < 0.35
                ? `${client.phone.slice(0, 4)} ${client.phone.slice(4, 7)} ${client.phone.slice(7)}`
                : client.phone;
          customerType = isRepeat
            ? CANONICAL_VALUES.CUSTOMER_TYPE_REPEAT
            : CANONICAL_VALUES.CUSTOMER_TYPE_NEW;
          seenCustomers.add(client.phone);
        }

        // Independent multi-service TRUE/FALSE checkboxes (realistic bundles allowed!)
        const primaryRoll = rand();
        if (primaryRoll < 0.34) {
          indBraiding = true;
          braidType = BRAID_STYLES[Math.floor(rand() * BRAID_STYLES.length)];
          amountRwf += roundToThousand((22000 + rand() * 28000) * growthMultiplier);
          // 22% of braiding visits also purchase a hair product or accessory in the same transaction
          if (rand() < 0.14) {
            indProducts = true;
            const prod = HAIR_PRODUCTS[Math.floor(rand() * HAIR_PRODUCTS.length)];
            const qty = 1 + (rand() < 0.25 ? 1 : 0);
            productAccessoryName = prod.name;
            quantitySold = String(qty);
            amountRwf += prod.unitRwf * qty;
          } else if (rand() < 0.14) {
            indAccessories = true;
            const acc = HAIR_ACCESSORIES[Math.floor(rand() * HAIR_ACCESSORIES.length)];
            const qty = 1 + (rand() < 0.3 ? 1 : 0);
            productAccessoryName = acc.name;
            quantitySold = String(qty);
            amountRwf += acc.unitRwf * qty;
          }
        } else if (primaryRoll < 0.54) {
          indTreatment = true;
          treatmentDetails = TREATMENT_DETAILS[Math.floor(rand() * TREATMENT_DETAILS.length)];
          amountRwf += roundToThousand((15000 + rand() * 14000) * growthMultiplier);
          // Sometimes combined with Hair Washing Only or Hair Products Sale
          if (rand() < 0.18) {
            indProducts = true;
            const prod = HAIR_PRODUCTS[Math.floor(rand() * HAIR_PRODUCTS.length)];
            productAccessoryName = prod.name;
            quantitySold = '1';
            amountRwf += prod.unitRwf;
          }
        } else if (primaryRoll < 0.72) {
          indWashing = true;
          amountRwf += roundToThousand((8000 + rand() * 9000) * growthMultiplier);
        } else if (primaryRoll < 0.84) {
          indProducts = true;
          const prod = HAIR_PRODUCTS[Math.floor(rand() * HAIR_PRODUCTS.length)];
          const qty = 1 + Math.floor(rand() * 3);
          productAccessoryName = prod.name;
          quantitySold = String(qty);
          amountRwf += prod.unitRwf * qty;
        } else if (primaryRoll < 0.93) {
          indAccessories = true;
          const acc = HAIR_ACCESSORIES[Math.floor(rand() * HAIR_ACCESSORIES.length)];
          const qty = 1 + Math.floor(rand() * 3);
          productAccessoryName = acc.name;
          quantitySold = String(qty);
          amountRwf += acc.unitRwf * qty;
        } else {
          indOther = true;
          treatmentDetails = OTHER_SALON_DETAILS[Math.floor(rand() * OTHER_SALON_DETAILS.length)];
          amountRwf += roundToThousand((18000 + rand() * 24000) * growthMultiplier);
        }

        if (indBraiding || indWashing || indTreatment || indOther) {
          serviceLocation =
            rand() < 0.22
              ? CANONICAL_VALUES.SERVICE_LOCATION_HOME
              : CANONICAL_VALUES.SERVICE_LOCATION_SALON;
        }
      }

      const selectedLabels: string[] = [];
      if (indBraiding) selectedLabels.push('Hair Braiding');
      if (indWashing) selectedLabels.push('Hair Washing Only');
      if (indTreatment) selectedLabels.push('Hair Treatment or Relaxing');
      if (indProducts) selectedLabels.push('Hair Products Sale');
      if (indAccessories) selectedLabels.push('Hair Accessories Sale');
      if (indOther) selectedLabels.push('Other Salon Service');

      const paymentMethod = pickWeighted(rand, PAYMENT_METHODS);
      const paymentType = isSchool
        ? rand() < 0.55
          ? 'Installment'
          : 'Full Payment'
        : pickWeighted(rand, PAYMENT_TYPES);
      const whoReceived = isSchool
        ? STAFF_MEMBERS[3]
        : indBraiding
          ? rand() < 0.55
            ? STAFF_MEMBERS[0]
            : STAFF_MEMBERS[1]
          : indTreatment || indWashing
            ? STAFF_MEMBERS[2]
            : STAFF_MEMBERS[4];

      const notes = isSchool
        ? studentName
          ? `Academy tuition/training payment — ${studentName} (sample)`
          : 'General school training fee receipt (sample)'
        : serviceLocation === CANONICAL_VALUES.SERVICE_LOCATION_HOME
          ? 'Home service appointment in Kigali (sample)'
          : 'Salon reception record (sample)';

      rawIncomeRows.push({
        [INCOME_COLUMNS.SUBMISSION_ID]: submissionId,
        [INCOME_COLUMNS.RESPONDENT_ID]: respondentId,
        [INCOME_COLUMNS.SUBMITTED_AT]: submittedAt,
        [INCOME_COLUMNS.DATE_PAYMENT_RECEIVED]: isoDate,
        [INCOME_COLUMNS.BUSINESS_ACTIVITY]: businessActivity,
        [INCOME_COLUMNS.CUSTOMER_NAME]: customerName,
        [INCOME_COLUMNS.CUSTOMER_PHONE]: customerPhone,
        [INCOME_COLUMNS.CUSTOMER_TYPE]: customerType,
        [INCOME_COLUMNS.SERVICES_PRIMARY]: selectedLabels.join(', '),
        [INCOME_COLUMNS.IND_HAIR_BRAIDING]: indBraiding ? 'TRUE' : 'FALSE',
        [INCOME_COLUMNS.IND_HAIR_WASHING]: indWashing ? 'TRUE' : 'FALSE',
        [INCOME_COLUMNS.IND_HAIR_TREATMENT]: indTreatment ? 'TRUE' : 'FALSE',
        [INCOME_COLUMNS.IND_HAIR_PRODUCTS]: indProducts ? 'TRUE' : 'FALSE',
        [INCOME_COLUMNS.IND_HAIR_ACCESSORIES]: indAccessories ? 'TRUE' : 'FALSE',
        [INCOME_COLUMNS.IND_OTHER_SALON]: indOther ? 'TRUE' : 'FALSE',
        [INCOME_COLUMNS.HAIRSTYLE_OR_BRAID_TYPE]: braidType,
        [INCOME_COLUMNS.SERVICE_LOCATION]: serviceLocation,
        [INCOME_COLUMNS.TREATMENT_OR_SERVICE_DETAILS]: treatmentDetails,
        [INCOME_COLUMNS.PRODUCT_ACCESSORY_NAME]: productAccessoryName,
        [INCOME_COLUMNS.QUANTITY_SOLD]: quantitySold,
        [INCOME_COLUMNS.AMOUNT_RECEIVED_RWF]: String(amountRwf),
        [INCOME_COLUMNS.PAYMENT_METHOD]: paymentMethod,
        [INCOME_COLUMNS.PAYMENT_TYPE]: paymentType,
        [INCOME_COLUMNS.WHO_RECEIVED_PAYMENT]: whoReceived,
        [INCOME_COLUMNS.ADDITIONAL_NOTES]: notes,
        [INCOME_COLUMNS.STUDENT_NAME]: studentName,
      });
    }

    // Monthly Fixed Expenses on 1st and 25th of each month
    if (dayOfMonth === 1) {
      for (const fx of FIXED_EXPENSES.slice(0, 2)) {
        const submissionId = `SAMPLE-EXP-${expCounter++}`;
        rawExpenseRows.push({
          [EXPENSE_COLUMNS.SUBMISSION_ID]: submissionId,
          [EXPENSE_COLUMNS.RESPONDENT_ID]: `RESP-E-${expCounter}`,
          [EXPENSE_COLUMNS.SUBMITTED_AT]: `${isoDate} 08:30:00`,
          [EXPENSE_COLUMNS.DATE_OF_EXPENSE]: isoDate,
          [EXPENSE_COLUMNS.EXPENSE_TYPE]: 'Fixed Expense',
          [EXPENSE_COLUMNS.FIXED_EXPENSE_CATEGORY]: fx.fixedCategory,
          [EXPENSE_COLUMNS.WHAT_EXACTLY_PAID_FOR]: fx.paidFor,
          [EXPENSE_COLUMNS.OTHER_EXPENSE_CATEGORY]: '',
          [EXPENSE_COLUMNS.WHAT_EXACTLY_PURCHASED]: '',
          [EXPENSE_COLUMNS.PRODUCTS_OR_ACCESSORIES_PURCHASED]: '',
          [EXPENSE_COLUMNS.QUANTITY_PURCHASED]: '',
          [EXPENSE_COLUMNS.ALLOWANCE_PURPOSE]: '',
          [EXPENSE_COLUMNS.ALLOWANCE_RECIPIENT]: '',
          [EXPENSE_COLUMNS.BUSINESS_DEPARTMENT]: fx.department,
          [EXPENSE_COLUMNS.AMOUNT_PAID_RWF]: String(fx.amountRwf),
          [EXPENSE_COLUMNS.PAYMENT_METHOD]: 'Bank Transfer',
          [EXPENSE_COLUMNS.PAID_BY]: 'Solvie Uwimana',
          [EXPENSE_COLUMNS.RECIPIENT]: fx.recipient,
          [EXPENSE_COLUMNS.ADDITIONAL_NOTES]: `${fx.paidFor} (sample)`,
        });
      }
    }

    if (dayOfMonth === 25) {
      const fx = FIXED_EXPENSES[2];
      const submissionId = `SAMPLE-EXP-${expCounter++}`;
      rawExpenseRows.push({
        [EXPENSE_COLUMNS.SUBMISSION_ID]: submissionId,
        [EXPENSE_COLUMNS.RESPONDENT_ID]: `RESP-E-${expCounter}`,
        [EXPENSE_COLUMNS.SUBMITTED_AT]: `${isoDate} 15:00:00`,
        [EXPENSE_COLUMNS.DATE_OF_EXPENSE]: isoDate,
        [EXPENSE_COLUMNS.EXPENSE_TYPE]: 'Fixed Expense',
        [EXPENSE_COLUMNS.FIXED_EXPENSE_CATEGORY]: fx.fixedCategory,
        [EXPENSE_COLUMNS.WHAT_EXACTLY_PAID_FOR]: fx.paidFor,
        [EXPENSE_COLUMNS.OTHER_EXPENSE_CATEGORY]: '',
        [EXPENSE_COLUMNS.WHAT_EXACTLY_PURCHASED]: '',
        [EXPENSE_COLUMNS.PRODUCTS_OR_ACCESSORIES_PURCHASED]: '',
        [EXPENSE_COLUMNS.QUANTITY_PURCHASED]: '',
        [EXPENSE_COLUMNS.ALLOWANCE_PURPOSE]: '',
        [EXPENSE_COLUMNS.ALLOWANCE_RECIPIENT]: '',
        [EXPENSE_COLUMNS.BUSINESS_DEPARTMENT]: fx.department,
        [EXPENSE_COLUMNS.AMOUNT_PAID_RWF]: String(fx.amountRwf),
        [EXPENSE_COLUMNS.PAYMENT_METHOD]: 'Bank Transfer',
        [EXPENSE_COLUMNS.PAID_BY]: 'Solvie Uwimana',
        [EXPENSE_COLUMNS.RECIPIENT]: fx.recipient,
        [EXPENSE_COLUMNS.ADDITIONAL_NOTES]: `${fx.paidFor} (sample)`,
      });
    }

    // Operating & Staff Allowance expenses
    if (offset <= 2 || rand() < 0.55) {
      const isAllowance = rand() < 0.28;
      const submissionId = `SAMPLE-EXP-${expCounter++}`;
      const paymentMethod = pickWeighted(rand, PAYMENT_METHODS);

      if (isAllowance) {
        const purpose = ALLOWANCE_PURPOSES[Math.floor(rand() * ALLOWANCE_PURPOSES.length)];
        const staffRecipient = STAFF_MEMBERS[Math.floor(rand() * 4)];
        const amountRwf = roundToThousand(4000 + rand() * 14000);

        rawExpenseRows.push({
          [EXPENSE_COLUMNS.SUBMISSION_ID]: submissionId,
          [EXPENSE_COLUMNS.RESPONDENT_ID]: `RESP-E-${expCounter}`,
          [EXPENSE_COLUMNS.SUBMITTED_AT]: `${isoDate} 17:15:00`,
          [EXPENSE_COLUMNS.DATE_OF_EXPENSE]: isoDate,
          [EXPENSE_COLUMNS.EXPENSE_TYPE]: CANONICAL_VALUES.EXPENSE_TYPE_STAFF_ALLOWANCE,
          [EXPENSE_COLUMNS.FIXED_EXPENSE_CATEGORY]: '',
          [EXPENSE_COLUMNS.WHAT_EXACTLY_PAID_FOR]: '',
          [EXPENSE_COLUMNS.OTHER_EXPENSE_CATEGORY]: '',
          [EXPENSE_COLUMNS.WHAT_EXACTLY_PURCHASED]: '',
          [EXPENSE_COLUMNS.PRODUCTS_OR_ACCESSORIES_PURCHASED]: '',
          [EXPENSE_COLUMNS.QUANTITY_PURCHASED]: '',
          [EXPENSE_COLUMNS.ALLOWANCE_PURPOSE]: purpose,
          [EXPENSE_COLUMNS.ALLOWANCE_RECIPIENT]: staffRecipient,
          [EXPENSE_COLUMNS.BUSINESS_DEPARTMENT]:
            staffRecipient === 'Beatrice Uwamariya' ? 'School Work' : 'Salon Work',
          [EXPENSE_COLUMNS.AMOUNT_PAID_RWF]: String(amountRwf),
          [EXPENSE_COLUMNS.PAYMENT_METHOD]: paymentMethod,
          [EXPENSE_COLUMNS.PAID_BY]: 'Solvie Uwimana',
          [EXPENSE_COLUMNS.RECIPIENT]: staffRecipient,
          [EXPENSE_COLUMNS.ADDITIONAL_NOTES]: `${purpose} for ${staffRecipient} (sample)`,
        });
      } else {
        const tpl = pickWeighted(
          rand,
          OTHER_EXPENSE_TEMPLATES.map((t) => ({ value: t, weight: t.weight }))
        );
        const amountRwf = roundToThousand(tpl.minRwf + rand() * (tpl.maxRwf - tpl.minRwf));
        const recipient = tpl.recipients[Math.floor(rand() * tpl.recipients.length)];
        const paidBy =
          tpl.department === 'School Work'
            ? 'Beatrice Uwamariya'
            : rand() < 0.65
              ? 'Solvie Uwimana'
              : STAFF_MEMBERS[Math.floor(rand() * 3)];
        const qtyStr = tpl.qtyRange
          ? String(
              tpl.qtyRange[0] +
                Math.floor(rand() * (tpl.qtyRange[1] - tpl.qtyRange[0] + 1))
            )
          : '';

        rawExpenseRows.push({
          [EXPENSE_COLUMNS.SUBMISSION_ID]: submissionId,
          [EXPENSE_COLUMNS.RESPONDENT_ID]: `RESP-E-${expCounter}`,
          [EXPENSE_COLUMNS.SUBMITTED_AT]: `${isoDate} 12:20:00`,
          [EXPENSE_COLUMNS.DATE_OF_EXPENSE]: isoDate,
          [EXPENSE_COLUMNS.EXPENSE_TYPE]: 'Other Expense',
          [EXPENSE_COLUMNS.FIXED_EXPENSE_CATEGORY]: '',
          [EXPENSE_COLUMNS.WHAT_EXACTLY_PAID_FOR]: '',
          [EXPENSE_COLUMNS.OTHER_EXPENSE_CATEGORY]: tpl.category,
          [EXPENSE_COLUMNS.WHAT_EXACTLY_PURCHASED]: tpl.purchased,
          [EXPENSE_COLUMNS.PRODUCTS_OR_ACCESSORIES_PURCHASED]: tpl.productsPurchased,
          [EXPENSE_COLUMNS.QUANTITY_PURCHASED]: qtyStr,
          [EXPENSE_COLUMNS.ALLOWANCE_PURPOSE]: '',
          [EXPENSE_COLUMNS.ALLOWANCE_RECIPIENT]: '',
          [EXPENSE_COLUMNS.BUSINESS_DEPARTMENT]: tpl.department,
          [EXPENSE_COLUMNS.AMOUNT_PAID_RWF]: String(amountRwf),
          [EXPENSE_COLUMNS.PAYMENT_METHOD]: paymentMethod,
          [EXPENSE_COLUMNS.PAID_BY]: paidBy,
          [EXPENSE_COLUMNS.RECIPIENT]: recipient,
          [EXPENSE_COLUMNS.ADDITIONAL_NOTES]: `${tpl.purchased} (sample)`,
        });
      }
    }
  }

  return { rawIncomeRows, rawExpenseRows };
}
