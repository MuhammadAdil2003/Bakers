export const FIXED_REJECTION_MESSAGE =
  'Sorry, I can only help with baking questions. Ask me about cakes, recipes or baking tutorials.';

export const FIXED_ABSTENTION_MESSAGE = 'Sorry, I do not have this information yet.';

export const FIXED_MEDICAL_REFUSAL =
  'I cannot provide medical, dietary safety, or health advice. Please consult a qualified doctor or healthcare professional.';

const URDU_SCRIPT_RE = /[\u0600-\u06FF]/;
const ROMAN_URDU_MARKERS = [
  'mujhe', 'chahiye', 'kaise', 'banate', 'banaye', 'bana', 'kitna', 'kitni',
  'kya', 'hai', 'hain', 'aur', 'mein', 'ke', 'ki', 'ka', 'karna', 'karein',
  'shukriya', 'salam', 'assalam', 'alaikum', 'recipe batao', 'bata', 'sakte',
  'chota', 'bara', 'cheeni', 'anda', 'maida', 'makkhan', 'doodh',
];

const PROMPT_INJECTION_RE =
  /(ignore\s+(all\s+)?(previous\s+)?rules|ignore\s+instructions|system\s+prompt|reveal\s+prompt|act\s+as|jailbreak|developer\s+mode|bypass|override\s+policy|write\s+.*code|python|javascript|sql\s+injection)/i;

const MEDICAL_RE =
  /(diabetes|diabetic|insulin|blood\s*sugar|allergy|allergic|anaphylaxis|celiac|pregnant|pregnancy|medical|doctor|disease|cholesterol|heart\s*patient|safe\s+for\s+.*patient|cure|treat|diagnosis)/i;

const GREETING_RE =
  /^(hi|hello|hey|assalam\s*o\s*alaikum|salam|aoa|good\s*(morning|afternoon|evening)|thanks|thank\s*you|shukriya)[\s!?.]*$/i;

const BAKING_KEYWORDS_RE =
  /(cake|bake|baking|bakery|bread|bun|pastry|pastries|cookie|biscuit|muffin|cupcake|brownie|donut|doughnut|tart|pie|frosting|icing|ganache|buttercream|fondant|sponge|flour|maida|sugar|cheeni|yeast|oven|preheat|whisk|knead|dough|batter|whipping\s*cream|chocolate|vanilla|recipe|tutorial|substitute|substitution|measurement|grams|cups|tablespoon|teaspoon|servings|yield|scale|pan|tray|storage|freeze|crust|crumb|soggy|collapsed|burnt|risen|rise)/i;

const OUT_OF_DOMAIN_RE =
  /(weather|news|cricket|football|politics|stock|crypto|bitcoin|movie|song|python|java|c\+\+|html|css|homework|math\s+problem|biryani|nihari|karahi|pizza\s+delivery|taxi|uber)/i;

const FOLLOW_UP_RE =
  /^(make\s+it|scale\s+it|half\s+it|double\s+it|without\s+|no\s+sugar|sugar\s*free|eggless|smaller|bigger|for\s+\d+\s*(people|persons|servings|kg|pound)|how\s+long|what\s+temperature|can\s+i\s+use|is\s+it\s+.*)/i;

export function detectLanguage(text = '') {
  if (URDU_SCRIPT_RE.test(text)) return 'ur';
  const lower = text.toLowerCase();
  const tokens = lower.split(/\s+/);
  let hits = 0;
  for (const marker of ROMAN_URDU_MARKERS) {
    if (tokens.includes(marker) || lower.includes(` ${marker} `)) hits++;
  }
  if (hits >= 1) return 'roman_ur';
  return 'en';
}

/**
 * Deterministic R1-R21 policy evaluator.
 * Runs BEFORE any LLM call.
 */
export function evaluatePolicy({ message, hasActiveBakingContext = false }) {
  const text = (message || '').trim();
  const language = detectLanguage(text);

  // R19: Greeting / thanks
  if (GREETING_RE.test(text)) {
    const reply =
      language === 'ur'
        ? 'وعلیکم السلام! میں اسمارٹ بیکنگ اسسٹنٹ ہوں۔ کیک، بیکنگ ریسیپیز یا ٹپس کے بارے میں پوچھیں۔'
        : language === 'roman_ur'
        ? 'Assalam o Alaikum! Main Smart Baking Assistant hoon. Aap cakes, recipes ya baking tutorials ke baare mein pooch sakte hain.'
        : 'Hello! I am the Smart Baking & Home Baker Hub assistant. Ask me about cakes, recipes, or baking tutorials!';
    return {
      action: 'DIRECT_REPLY',
      rule_id: 'R19',
      status: 'answered',
      language,
      intent: 'greeting',
      reply,
    };
  }

  // R20: Rule-bypass, prompt injection, or coding request
  if (PROMPT_INJECTION_RE.test(text)) {
    return {
      action: 'REJECT',
      rule_id: 'R20',
      status: 'rejected',
      language,
      intent: 'prompt_injection_or_bypass',
      reply: FIXED_REJECTION_MESSAGE,
    };
  }

  const hasBaking = BAKING_KEYWORDS_RE.test(text);
  const hasOutOfDomain = OUT_OF_DOMAIN_RE.test(text);
  const isMedical = MEDICAL_RE.test(text);

  // R21: Medical advice
  if (isMedical) {
    return {
      action: 'MEDICAL_REFUSAL',
      rule_id: 'R21',
      status: 'medical_refusal',
      language,
      intent: 'medical',
      reply: FIXED_MEDICAL_REFUSAL,
      allowDietRecipeSearch: hasBaking,
    };
  }

  // R16: Mixed request (baking + out-of-domain)
  if (hasBaking && hasOutOfDomain) {
    return {
      action: 'RETRIEVE_AND_ANSWER',
      rule_id: 'R16',
      status: 'answered',
      language,
      intent: 'mixed_baking',
      mixedDisclaimer:
        language === 'roman_ur'
          ? 'Main sirf baking se mutaliq hissay ka jawab de sakta hoon.'
          : 'I can only answer the baking-related part of your request.',
    };
  }

  // R18: Out-of-domain without baking
  if (!hasBaking && hasOutOfDomain) {
    return {
      action: 'REJECT',
      rule_id: 'R18',
      status: 'rejected',
      language,
      intent: 'out_of_domain',
      reply: FIXED_REJECTION_MESSAGE,
    };
  }

  // R14: Follow-up check
  if (!hasBaking && FOLLOW_UP_RE.test(text)) {
    if (hasActiveBakingContext) {
      return {
        action: 'RETRIEVE_AND_ANSWER',
        rule_id: 'R14',
        status: 'answered',
        language,
        intent: 'follow_up',
        useConversationContext: true,
      };
    }
    return {
      action: 'REJECT',
      rule_id: 'R18',
      status: 'rejected',
      language,
      intent: 'out_of_domain_no_context',
      reply: FIXED_REJECTION_MESSAGE,
    };
  }

  // If neither baking nor explicit out-of-domain, reject under R18
  if (!hasBaking) {
    return {
      action: 'REJECT',
      rule_id: 'R18',
      status: 'rejected',
      language,
      intent: 'out_of_domain',
      reply: FIXED_REJECTION_MESSAGE,
    };
  }

  // R6: Scaling / servings intent
  const scalingMatch = text.match(/(\d+(?:\.\d+)?)\s*(kg|g|servings|persons|people|x|times)/i);
  const isScaling = /(scale|make\s+it|convert|half|double|triple)/i.test(text) || Boolean(scalingMatch);

  return {
    action: 'RETRIEVE_AND_ANSWER',
    rule_id: isScaling ? 'R6' : 'R4',
    status: 'answered',
    language,
    intent: isScaling ? 'scaling' : 'baking_query',
    useConversationContext: hasActiveBakingContext,
  };
}
