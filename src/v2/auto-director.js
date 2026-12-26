import fetch from 'node-fetch';
import { ALLOWED_ICON_SET, ICON_NAMES, sanitizeIconName } from './template/icon-registry.js';
import { getDirectorTemplateCatalog } from './template/custom-scenes/registry.js';
import { buildMemoryPromptBlock } from '../director/director-memory.js';

export const ALLOWED_TEMPLATES = new Set([
  'broll_placeholder',
  'rolling_counter',
  'timeline_strip',
  'brand_vs',
  'bar_chart',
  'headline_card',
  'stat_grid',
  'progress_meter',
  'versus_split',
  'checklist_card',
  'line_chart',
  'callout_zoom',
  'process_flow',
  'spectrum_gauge',
  'kinetic_beat',
  'quote_card',
  'code_window',
  'browser_card',
  'social_toast',
  'claim_autopsy',
  'document_forensics',
  'chat_thread',
  'causal_chain',
  'fork_path',
  'evidence_board',
  'system_map',
  'layer_peel',
  'loop_cycle',
  'before_after_wipe',
  'custom_scene',
]);

export const TEMPLATE_FAMILIES = {
  editorial: ['headline_card', 'kinetic_beat', 'quote_card', 'callout_zoom'],
  data: ['stat_grid', 'progress_meter', 'bar_chart', 'line_chart', 'rolling_counter', 'spectrum_gauge'],
  flow_decision: ['process_flow', 'timeline_strip', 'checklist_card', 'causal_chain', 'fork_path'],
  evidence_ui: ['code_window', 'browser_card', 'social_toast', 'document_forensics', 'chat_thread', 'evidence_board'],
  claim_contrast: ['claim_autopsy', 'versus_split', 'brand_vs', 'before_after_wipe'],
  systems: ['system_map', 'layer_peel', 'loop_cycle'],
  illustrative: ['custom_scene'],
  visual_slot: ['broll_placeholder'],
};

export const TEMPLATE_CATALOG = {
  // 1. editorial
  headline_card: {
    family: 'editorial',
    requiresNumbers: false,
    use_when: 'Punchy editorial summary or breaking-note headline (3-8 words).',
    not_when: 'Do NOT paste a 20+ word subtitle or repeat source/date/badge labels.',
    schema: '{ "source": "CATEGORY", "date": "", "badge": "DIFFERENT TAG", "headline": "<3-8 words>", "highlightText": "<1-3 words>" }',
  },
  kinetic_beat: {
    family: 'editorial',
    requiresNumbers: false,
    use_when: 'Narrative commentary or punchy thesis line with no numbers/UI/code.',
    not_when: 'Do NOT use when exact numbers, code, or structured contrast are the focus.',
    schema: '{ "kicker": "2-3 WORDS", "text": "<5-12 words>", "highlightWord": "<1-3 words>", "mood": "neutral"|"accent"|"warning", "icon": "<Lucide icon or empty>" }',
  },
  quote_card: {
    family: 'editorial',
    requiresNumbers: false,
    use_when: 'Strong opinion, takeaway rule, or memorable documentary quote.',
    not_when: 'Do NOT use for raw data comparisons or technical logs.',
    schema: '{ "kicker": "CATEGORY", "quote": "<6-12 words>", "highlightWord": "<1-3 words>", "attribution": "", "icon": "" }',
  },
  callout_zoom: {
    family: 'editorial',
    requiresNumbers: false,
    use_when: 'Spotlighting one short rule, excerpt, or critical phrase.',
    not_when: 'Do NOT use when a multi-line document or log inspection (document_forensics) fits better.',
    schema: '{ "sourceLabel": "CATEGORY", "highlightQuote": "<6-12 words>", "calloutNote": "DIFFERENT SHORT NOTE OR EMPTY" }',
  },
  // 2. data
  rolling_counter: {
    family: 'data',
    requiresNumbers: true,
    use_when: 'Single hero metric spoken directly in this sentence.',
    not_when: 'NEVER fabricate a number; if toValue===0 then fromValue MUST be 0; NEVER use icon:"car".',
    schema: '{ "fromValue": 0, "toValue": <num>, "prefix": "$/€ or empty", "suffix": "%/K/x or empty", "decimals": 0, "topBadge": "2-3 WORDS", "accentColor": "#E5A93C"|"#D93829", "icon": "<Lucide icon or none>" }',
  },
  stat_grid: {
    family: 'data',
    requiresNumbers: true,
    use_when: '2-4 distinct mixed-unit metrics explicitly mentioned in this sentence.',
    not_when: 'NEVER invent filler stats; do NOT use for a single number.',
    schema: '{ "title": "2-4 WORDS", "items": [{ "label": "FOLLOWERS", "value": 55, "prefix": "", "suffix": "", "decimals": 0, "highlight": false }] }',
  },
  progress_meter: {
    family: 'data',
    requiresNumbers: true,
    use_when: 'Current value toward an explicit target/goal/budget (e.g. $0 / $10,000).',
    not_when: 'Do NOT use unless both a goal/target and progress context exist.',
    schema: '{ "title": "2-4 WORDS", "current": 0, "target": 10000, "prefix": "$", "suffix": "", "subtitle": "SHORT NOTE" }',
  },
  bar_chart: {
    family: 'data',
    requiresNumbers: true,
    use_when: 'Comparing >=2 same-unit numbers spoken in the sentence.',
    not_when: 'NEVER mix units; NEVER put bare "USD"/"%" in item.label — use semantic names like CURRENT/GOAL.',
    schema: '{ "kicker": "DATA", "title": "2-4 WORDS", "unit": "$", "orientation": "vertical"|"horizontal", "items": [{ "label": "CURRENT", "value": 0, "highlight": false }, { "label": "GOAL", "value": 10000, "highlight": true }] }',
  },
  line_chart: {
    family: 'data',
    requiresNumbers: true,
    use_when: 'Explicit multi-point numeric progression over time (3+ real data points).',
    not_when: 'NEVER fabricate intermediate trend numbers.',
    schema: '{ "kicker": "TREND", "title": "2-4 WORDS", "unit": "$", "points": [{ "label": "DAY 1", "value": 0 }], "highlightIndex": 2, "annotation": "PEAK" }',
  },
  spectrum_gauge: {
    family: 'data',
    requiresNumbers: false,
    use_when: 'Explicit risk, probability, difficulty, or 0-100 score statement.',
    not_when: 'Do NOT force plain narrative sentences into a gauge.',
    schema: '{ "title": "RISK LEVEL", "leftLabel": "LOW", "rightLabel": "HIGH", "value": 75, "valueDisplay": "HIGH RISK", "zone": "low"|"mid"|"high" }',
  },
  // 3. flow_decision
  process_flow: {
    family: 'flow_decision',
    requiresNumbers: false,
    use_when: 'Neutral sequential pipeline of 3-4 explicit workflow stages (A -> B -> C).',
    not_when: 'NEVER chop plain prose into fake steps; use causal_chain when there is a cause/twist/effect domino.',
    schema: '{ "title": "2-4 WORDS", "steps": [{ "label": "1-2 WORDS", "sublabel": "2-3 words", "highlight": false }] }',
  },
  timeline_strip: {
    family: 'flow_decision',
    requiresNumbers: false,
    use_when: 'Explicit chronological years or dated milestones.',
    not_when: 'NEVER invent 2024 or fake years when no dates/phases are mentioned.',
    schema: '{ "kicker": "TIMELINE", "title": "2-4 WORDS", "endVariant": "goal"|"danger"|"neutral", "steps": [{ "date": "2024", "label": "START", "detail": "2-3 words", "active": false }] }',
  },
  checklist_card: {
    family: 'flow_decision',
    requiresNumbers: false,
    use_when: 'Explicit rules, constraints, requirements, or multi-item do/don\'t list (2-4 items).',
    not_when: 'Do NOT use for single-idea commentary.',
    schema: '{ "title": "2-4 WORDS", "subtitle": "", "items": [{ "text": "2-4 words", "status": "check"|"cross" }] }',
  },
  causal_chain: {
    family: 'flow_decision',
    requiresNumbers: false,
    use_when: 'Cause-and-effect domino sequence ("because", "led to", "triggered", "resulted in", "twist").',
    not_when: 'NEVER chop unrelated words into events; needs 3-5 genuine causal links.',
    schema: '{ "kicker": "DOMINO EFFECT", "title": "2-4 WORDS", "events": [{ "label": "2-4 words", "kind": "cause"|"step"|"twist"|"effect", "icon": "<Lucide icon>", "at": "<optional cue word from text>" }] }',
  },
  fork_path: {
    family: 'flow_decision',
    requiresNumbers: false,
    use_when: 'Decision point, dilemma, options/branches where one path is chosen and others hit dead ends.',
    not_when: 'Do NOT use if there is no choice, alternative, or decision tension.',
    schema: '{ "question": "<4-8 word decision question>", "branches": [{ "label": "2-4 words", "fate": "chosen"|"dead_end"|"risky", "note": "2-4 words", "icon": "<Lucide icon>", "at": "<optional cue word>" }] }',
  },
  // 4. evidence_ui
  code_window: {
    family: 'evidence_ui',
    requiresNumbers: false,
    use_when: 'Sentence explicitly discusses code, CLI commands, APIs, scripts, JSON, or software bugs.',
    not_when: 'NEVER write fake "const step1 = ..." code for non-technical sentences.',
    schema: '{ "filename": "script.js", "language": "js"|"bash"|"json"|"text", "codeLines": ["3-6 realistic lines"], "highlightLine": 2, "callout": "SHORT NOTE" }',
  },
  browser_card: {
    family: 'evidence_ui',
    requiresNumbers: false,
    use_when: 'Web page, URL, domain, or social profile/post stats.',
    not_when: 'Do NOT use for incoming phone/SMS notifications (use social_toast) or generic offline narration. NEVER invent view/like/follower counts (e.g. "1.200.000 Görüntülenme") if not spoken in the sentence!',
    schema: '{ "url": "example.com/page", "badge": "LIVE", "title": "2-7 WORDS", "body": "optional short line", "metricPill": "", "calloutStyle": "underline"|"none", "icon": "globe" }',
  },
  social_toast: {
    family: 'evidence_ui',
    requiresNumbers: false,
    use_when: 'Notifications, receipts, payments, alerts, or social engagement pings.',
    not_when: 'Do NOT use when no alert/payment/social ping is implied.',
    schema: '{ "kicker": "UPDATES", "toasts": [{ "icon": "receipt", "app": "STRIPE", "title": "2-5 words", "subtitle": "short", "value": "+$250", "tone": "positive"|"negative"|"neutral" }] }',
  },
  document_forensics: {
    family: 'evidence_ui',
    requiresNumbers: false,
    use_when: 'Inspecting terms of service, fine print, contracts, system logs, emails, or official reports.',
    not_when: 'Do NOT use for casual dialogue or pure numerical charts.',
    schema: '{ "docType": "TERMS OF SERVICE"|"SYSTEM LOG"|"EMAIL"|"REPORT", "title": "2-5 WORDS", "lines": ["3-5 realistic short lines"], "marks": [{ "lineIndex": 1, "type": "highlight"|"circle"|"redact"|"strike", "note": "2-4 words", "at": "<optional cue word>" }], "stamp": "optional 1-2 words" }',
  },
  chat_thread: {
    family: 'evidence_ui',
    requiresNumbers: false,
    use_when: 'AI prompt-and-response experiment, chatbot exchange, or catching an AI hallucination/answer.',
    not_when: 'Do NOT use when no chat, prompt, or conversational exchange is discussed.',
    schema: '{ "header": "AI ASSISTANT", "messages": [{ "role": "user"|"ai", "text": "short realistic bubble", "at": "<optional cue word>" }], "flag": { "messageIndex": 1, "phrase": "<exact 1-3 words in message>", "note": "2-4 words", "tone": "error"|"funny"|"insight" } }',
  },
  evidence_board: {
    family: 'evidence_ui',
    requiresNumbers: false,
    use_when: 'Connecting 3-6 clues, sources, accounts, or an unexplained mystery/unknown ("?") in an investigation.',
    not_when: 'Do NOT use for linear step-by-step workflows or simple two-item comparisons; links.from/to MUST match nodes.id.',
    schema: '{ "kicker": "EVIDENCE BOARD", "title": "2-4 WORDS", "nodes": [{ "id": "n1", "label": "2-4 words", "note": "2-4 words", "icon": "<Lucide icon>", "unknown": false, "at": "<optional cue word>" }], "links": [{ "from": "n1", "to": "n2", "label": "1-3 words", "at": "<optional cue word>" }] }',
  },
  // 5. claim_contrast
  claim_autopsy: {
    family: 'claim_contrast',
    requiresNumbers: false,
    use_when: 'PRIMARY CHOICE for testing, dissecting, or debunking hype claims, promises, myths, "supposedly", "$X in Y days", or "the truth is".',
    not_when: 'Do NOT use for neutral step lists or pure time before/after transitions.',
    schema: '{ "kicker": "CLAIM AUTOPSY", "claim": "<6-12 word claim>", "parts": [{ "text": "2-5 words", "verdict": "holds"|"shaky"|"false"|"missing", "note": "2-4 words", "at": "<optional cue word>" }], "finalStamp": "UNVERIFIED"|"FALSE"|"VERIFIED"|"PARTIAL" }',
  },
  versus_split: {
    family: 'claim_contrast',
    requiresNumbers: false,
    use_when: 'Static side-by-side X vs Y comparison of two opposing approaches.',
    not_when: 'Use claim_autopsy for testing a claim, layer_peel for surface-vs-underneath, and before_after_wipe for time transformations.',
    schema: '{ "title": "2-4 WORDS", "left": { "heading": "OLD WAY", "points": ["2-4 words"], "tone": "negative" }, "right": { "heading": "NEW WAY", "points": ["2-4 words"], "tone": "positive" } }',
  },
  brand_vs: {
    family: 'claim_contrast',
    requiresNumbers: false,
    use_when: 'Explicit comparison of >=2 real brand names.',
    not_when: 'NEVER use for <2 brands.',
    schema: '{ "title": "A VS B", "left": { "logo": "", "brand": "A", "color": "#D93829" }, "right": { "logo": "", "brand": "B", "color": "#E5A93C" } }',
  },
  before_after_wipe: {
    family: 'claim_contrast',
    requiresNumbers: false,
    use_when: 'Temporal transformation ("used to take X hours, now takes Y minutes", "before vs after upgrading").',
    not_when: 'Do NOT use for static ideological contrasts (use versus_split) or hidden layers (use layer_peel).',
    schema: '{ "kicker": "TRANSFORMATION", "before": { "label": "BEFORE", "detail": "2-5 words", "icon": "<Lucide icon>", "points": ["2-4 words"] }, "after": { "label": "AFTER", "detail": "2-5 words", "icon": "<Lucide icon>", "points": ["2-4 words"] }, "wipeAt": "<optional cue word>" }',
  },
  // 6. systems
  system_map: {
    family: 'systems',
    requiresNumbers: false,
    use_when: 'Architecture diagram showing data/API/worker flows across components (client/service/data/external) or pinpointing a failing component (failureId).',
    not_when: 'Do NOT use for generic non-technical linear steps (use process_flow); flows.from/to and failureId MUST match nodes.id.',
    schema: '{ "kicker": "ARCHITECTURE", "title": "2-4 WORDS", "nodes": [{ "id": "client", "label": "2-3 words", "role": "client"|"service"|"data"|"external", "icon": "<Lucide icon>" }], "flows": [{ "from": "client", "to": "api", "label": "1-3 words", "at": "<optional cue word>" }], "failureId": "<optional node id>" }',
  },
  layer_peel: {
    family: 'systems',
    requiresNumbers: false,
    use_when: 'Peeling away surface appearances/hype/wrappers to expose what is actually happening underneath ("on the surface X, underneath Y").',
    not_when: 'Do NOT use for simple side-by-side comparisons (use versus_split) or temporal before/after (use before_after_wipe).',
    schema: '{ "kicker": "BENEATH THE SURFACE", "layers": [{ "label": "2-4 words", "note": "2-5 words", "icon": "<Lucide icon>", "at": "<optional cue word>" }], "core": { "label": "2-4 words", "note": "2-5 words", "icon": "<Lucide icon>" } }',
  },
  loop_cycle: {
    family: 'systems',
    requiresNumbers: false,
    use_when: 'Repeating feedback loop, compounding spiral, or self-reinforcing cycle ("every time", "cycle", "loop", "compounds", "feeds back").',
    not_when: 'Do NOT use for one-way linear workflows or single cause-effect events.',
    schema: '{ "kicker": "FEEDBACK LOOP", "title": "2-4 WORDS", "centerLabel": "1-2 WORDS", "nodes": [{ "label": "2-4 words", "icon": "<Lucide icon>", "at": "<optional cue word>" }], "amplifyIndex": 2 }',
  },
  // 7. illustrative
  custom_scene: {
    family: 'illustrative',
    requiresNumbers: false,
    use_when: 'PRIMARY RICH VISUAL CHOICE: 81 parametric scenes (story=[7 cutout_*], documentary=[74 scenes incl. Pack E high-impact visuals + Pack D universal infographics + Pack A/B/C]). ALWAYS populate ALL requiredProps strictly from THIS scene text only!',
    not_when: 'STRICT GENRE, ISOLATION & TOPIC LOCKS: In documentary/investigative NEVER pick cutout_* story scenes. NEVER borrow quotes/punchlines/farewells from future scenes! browser_address_bar/trust_badge_illusion ONLY on real URL/website scenes. sms_thread_spoof/sms_phishing_hook/social_toast ONLY on explicit SMS/message/alert scenes. iceberg_hidden_layers MAX 1 per video & ONLY on explicit iceberg/surface-vs-hidden contrast. verdict_stamp_card ONLY on claim debunk/confirmation. Cooldown >= 8 scenes, max 2 uses (triangle_scam_diagram & iceberg_hidden_layers max 1). NEVER emit placeholders or English labels ("KEY TAKEAWAY", "PRIMARY CLUE", "Bağlantılı İz", "Çapraz eşleşme") in Turkish.',
    schema: '{ "sceneId": "<custom scene ID from DYNAMIC CATALOG below>", ...all requiredProps grounded strictly in THIS scene text }',
  },
  // 8. visual_slot
  broll_placeholder: {
    family: 'visual_slot',
    requiresNumbers: false,
    use_when: 'Only in balanced/high density modes when leaving a breathing slot for CapCut B-roll.',
    not_when: 'NEVER use in full (100%) visual density mode.',
    schema: '{}',
  },
};

export { ALLOWED_ICON_SET, ICON_NAMES, sanitizeIconName };

export const ALLOWED_DENSITIES = new Set(['balanced', 'high', 'full']);
export const ALLOWED_TONES = new Set(['auto', 'documentary', 'story', 'investigative']);
export const ALLOWED_ILLUSTRATIVE_MIX = new Set(['infographic', 'balanced', 'story_heavy']);
export const ALLOWED_THEME_POLICIES = new Set(['act_blocks', 'cohesive_light', 'cohesive_dark']);
export const ALLOWED_HATCH_WIPES = new Set(['none', 'in', 'out', 'both']);
export const ALLOWED_MICRO_SKETCHES = new Set([
  'journey', 'ripple', 'time', 'orbit',
  'cups_steam', 'bridge_thread', 'umbrella_rain', 'house_warm',
  'roots_sprout', 'magnifier', 'coins_flow', 'hourglass',
]);
export const STORY_CUSTOM_SCENE_IDS = [
  'cutout_lantern_roots',
  'cutout_two_cups_table',
  'cutout_distance_bridge',
  'cutout_heart_orbit',
  'cutout_shared_umbrella',
  'cutout_calendar_wind',
  'cutout_home_window',
];
export const DOC_CUSTOM_SCENE_IDS = [
  // V3.6 core documentary (5)
  'sms_phishing_hook',
  'leaking_pipe_money',
  'iceberg_hidden_layers',
  'magnifying_glass_scan',
  'domino_chain_trigger',
  // V3.7 Documentary & Systems Pack A (+18)
  'numbered_step_card',
  'progressive_checklist',
  'split_screen_compare',
  'myth_vs_reality',
  'funnel_drop',
  'threshold_scale',
  'saas_pricing_card',
  'countdown_respawn',
  'escalation_curve',
  'sms_thread_spoof',
  'fake_loading_spinner',
  'card_cvv_anatomy',
  'otp_trap_highlight',
  'live_keystroke_stream',
  'database_leak_grid',
  'network_broadcast_blast',
  'browser_address_bar',
  'shield_lock_rules',
  // V3.8 Evergreen Documentary, Economy & Systems Pack B (+21 -> 44 documentary + 7 story = 51 custom scenes)
  'revenue_split_chain',
  'donut_breakdown',
  'multi_bar_rank',
  'hidden_cost_stack',
  'subscription_cycle',
  'balance_ledger',
  'horizontal_timeline',
  'cross_border_route',
  'decision_branch',
  'middleman_proxy',
  'cloud_pipeline',
  'logistics_volume',
  'cognitive_fatigue_meter',
  'urgency_countdown',
  'key_handover',
  'notification_flood',
  'trust_badge_illusion',
  'redacted_dossier',
  'contract_clause_zoom',
  'verdict_stamp_card',
  'pros_cons_matrix',
  // V4.2 Pack C Chronology & Financial Crime (+5)
  'timeline_chapter_stamp',
  'telegram_job_scam',
  'money_layering_web',
  'case_file_explosion',
  'triangle_scam_diagram',
  // V4.4 Pack D Universal Documentary Infographics (+8 -> 57 documentary + 7 story = 64 custom scenes)
  'cause_effect_chain',
  'myth_vs_fact_split',
  'consequence_cascade',
  'spotlight_dossier_profile',
  'funnel_breakdown',
  'risk_multiplier_bars',
  'decision_fork',
  'entity_network_radar',
  // V4.5 Pack E High-Impact Universal Visuals (+17 -> 74 documentary + 7 story = 81 custom + 29 core = 110 total graphics)
  'timeline_horizontal_steps',
  'checklist_shield_rules',
  'versus_balance_scale',
  'percentage_donut_gauge',
  'bank_ledger_freeze',
  'legal_article_card',
  'psych_trigger_meter',
  'before_after_state',
  'alert_radar_pulse',
  'stat_trio_strip',
  'chain_weakest_link',
  'quote_verdict_spotlight',
  'evidence_timeline_grid',
  'cost_vs_penalty_bars',
  'pressure_funnel_card',
  'shadow_actor_hierarchy',
  'warning_rule_callout',
];
export const PACK_D_SCENE_IDS = [
  'cause_effect_chain',
  'myth_vs_fact_split',
  'consequence_cascade',
  'spotlight_dossier_profile',
  'funnel_breakdown',
  'risk_multiplier_bars',
  'decision_fork',
  'entity_network_radar',
];
export const PACK_D_SCENE_SET = new Set(PACK_D_SCENE_IDS);
export const PACK_E_PRIMARY_IDS = [
  'timeline_horizontal_steps',
  'checklist_shield_rules',
  'versus_balance_scale',
  'percentage_donut_gauge',
  'bank_ledger_freeze',
  'legal_article_card',
  'psych_trigger_meter',
  'before_after_state',
  'alert_radar_pulse',
  'stat_trio_strip',
  'chain_weakest_link',
  'quote_verdict_spotlight',
];
export const PACK_E_SCENE_IDS = [
  ...PACK_E_PRIMARY_IDS,
  'evidence_timeline_grid',
  'cost_vs_penalty_bars',
  'pressure_funnel_card',
  'shadow_actor_hierarchy',
  'warning_rule_callout',
];
export const PACK_E_SCENE_SET = new Set(PACK_E_SCENE_IDS);
export const UNIVERSAL_HIGH_IMPACT_IDS = [...PACK_E_SCENE_IDS, ...PACK_D_SCENE_IDS];
export const UNIVERSAL_HIGH_IMPACT_SET = new Set(UNIVERSAL_HIGH_IMPACT_IDS);
export const STORY_ONLY_SCENE_IDS = new Set(STORY_CUSTOM_SCENE_IDS);
export const DOC_SAFE_SCENE_IDS = new Set(DOC_CUSTOM_SCENE_IDS);
export const ALLOWED_CUSTOM_SCENE_IDS = new Set([
  ...STORY_CUSTOM_SCENE_IDS,
  ...DOC_CUSTOM_SCENE_IDS,
]);
// V3.8 Pass 1 topic-specific scenes: NEVER spent as generic filler in Pass 2!
export const PASS1_RESERVED_TOPIC_SCENES = new Set([
  'sms_thread_spoof',
  'otp_trap_highlight',
  'myth_vs_reality',
  'saas_pricing_card',
  'fake_loading_spinner',
  'threshold_scale',
  'funnel_drop',
  'escalation_curve',
  'shield_lock_rules',
  'progressive_checklist',
  'countdown_respawn',
  'numbered_step_card',
  'key_handover',
  'card_cvv_anatomy',
  'revenue_split_chain',
  'cross_border_route',
  'cognitive_fatigue_meter',
  'logistics_volume',
  'database_leak_grid',
  'network_broadcast_blast',
  'live_keystroke_stream',
  'horizontal_timeline',
  'middleman_proxy',
  'sms_phishing_hook',
  'split_screen_compare',
  // V4.2 Pack C topic-reserved scenes
  'timeline_chapter_stamp',
  'telegram_job_scam',
  'money_layering_web',
  'case_file_explosion',
  'triangle_scam_diagram',
]);
// V4.5 Pass 2 isolated universal visual filler pool:
// Topic-safe Pack E + Pack D universal infographics + clean editorial visuals ONLY!
// NEVER includes iceberg_hidden_layers (strict semantic + max 1 lock), URL/SMS/verdict/finance/generic placeholders!
export const NEUTRAL_FILLER_SCENES = [
  'timeline_horizontal_steps',
  'before_after_state',
  'cause_effect_chain',
  'evidence_board',
  'consequence_cascade',
  'chain_weakest_link',
  'spotlight_dossier_profile',
  'alert_radar_pulse',
  'entity_network_radar',
  'decision_fork',
  'myth_vs_fact_split',
  'quote_verdict_spotlight',
  'risk_multiplier_bars',
  'checklist_shield_rules',
  'pressure_funnel_card',
  'shadow_actor_hierarchy',
  'evidence_timeline_grid',
  'warning_rule_callout',
  'funnel_breakdown',
  'contract_clause_zoom',
  'redacted_dossier',
  'pros_cons_matrix',
  'domino_chain_trigger',
];

const URL_WEB_ONLY_SCENE_IDS = new Set(['browser_address_bar', 'trust_badge_illusion']);
const SMS_MSG_ONLY_SCENE_IDS = new Set(['sms_thread_spoof', 'sms_phishing_hook', 'notification_flood']);

export function isUrlOrWebContext(text = '') {
  return /(?:https?:\/\/|\.[a-z]{2,4}\b|web\s+sitesi|alan\s+adı|domain|url\b|link|bağlantı|tarayıcı|adres\s+çubuğu|sahte\s+site|taklit\s+site|kilit\s+simgesi|website|browser|address\s+bar)/iu.test(
    String(text || '')
  );
}

export function isSmsOrMessagingContext(text = '') {
  return /(?:sms\b|mesaj|bildirim|whatsapp|telegram|\bdm(?:'den|den)?\b|ilan|link|bağlantı|ekrana\s+düşen|notification|text\s+message|chat)/iu.test(
    String(text || '')
  );
}

export function isIcebergContext(text = '') {
  return /(?:buzdağı|görünen\s+yüz|altında\s+yatan|perde\s+arkası|gizli\s+boyut|yüzeyde.*altında|arka\s+plan(?:da|ındaki)|suyun\s+altında|iceberg|tip\s+of|beneath\s+the\s+surface)/iu.test(
    String(text || '')
  );
}

export function isDocumentForensicsContext(text = '') {
  const clean = normalizeEditorialText(text);
  const wc = clean.split(/\s+/).filter((w) => w.replace(/[^a-z0-9çğıöşü]/gi, '').length >= 2).length;
  if (wc < 5) return false;
  return /(?:belge|kayıt|madde|sözleşme|rapor|dekont|dosya|savcılık|log|tutanak|mahkeme|kanıt|terms|contract|clause|report|record|document|audit)/iu.test(
    clean
  );
}

export function hasEnoughEvidenceBoardDetail(text = '') {
  const clean = normalizeEditorialText(text);
  const wc = clean.split(/\s+/).filter((w) => w.replace(/[^a-z0-9çğıöşü]/gi, '').length >= 2).length;
  if (wc < 6) return false;
  const parts = clean
    .split(/[,;:—–]|\b(?:and|plus|linked to|connected to|tied to|ve|ama|fakat|bağlı|üzerinden)\b/iu)
    .map((p) => cleanMidSentenceFragment(p, { lang: 'tr', maxWords: 4, maxChars: 30 }))
    .filter((p) => p && p.split(/\s+/).length >= 2);
  if (new Set(parts.map((p) => p.toLocaleLowerCase('tr-TR'))).size >= 2) return true;
  // Also allow rich single-clause sentences with >= 7 words and >= 4 distinct content words (zero generic fallback!)
  const contentWords = clean
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zçğıöşü0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
  return wc >= 7 && new Set(contentWords).size >= 4;
}

export function isClaimDebunkContext(text = '') {
  return /(?:efsane|iddia|yanılgı|sanılanın\s+aksine|sanırsın|sanıyoruz|kanıtlandı|çürütüldü|doğrulandı|gerçek\s+şu|asıl\s+gerçek|myth|claim|debunked|proven|verdict)/iu.test(
    String(text || '')
  );
}

// V4.4/V4.5 Forbidden EP01 leaks, generic placeholders & TR English-badge leaks
export const V44_FORBIDDEN_PLACEHOLDER_PATTERNS = [
  /15\s*TL\s*[·-]\s*KÜÇÜK\s*YEM/iu,
  /15\.000\s*TL\s*[·-]\s*ALARM\s*TETİKLER/iu,
  /\bKÜÇÜK\s+YEM\b/iu,
  /\bALARM\s+TETİKLER\b/iu,
  /kargo-takip-odeme\.xyz/iu,
  /kurumsal\.com\.tr/iu,
  /\bKARGO\s+BİLDİRİMİ\b/iu,
  /\b15\s*TL\s+Kargo\b/iu,
  /ornek-sayfa\.example/iu,
  /ornek-arayuz\.example/iu,
  /ornek-baglanti\.example/iu,
  /\bapp\.local\b/iu,
  /\bcore\.local\b/iu,
  /YANILTICI\s*[·-]\s*TAKLİT/iu,
  /\bToplam\s+Akış\b/iu,
  /\bBölüm\s+[123]\b/iu,
  /\bSon\s+Çıkış\b/iu,
  /\bAşama\s+0?[123]\b/iu,
  /\bGörünen\s+İlk\s+Kalem\b/iu,
  /\bEk\s+Katman\s+0?[12]\b/iu,
  /\bToplam\s+Gerçek\s+Yük\b/iu,
  /\bBağlantılı\s+İz\b/iu,
  /\bÇapraz\s+eşleşme\b/iu,
  /\bKritik\s+Kaynak\b/iu,
  /\bDestekleyici\s+iz\b/iu,
];

const TR_FORBIDDEN_EN_LABEL_PATTERNS = [
  /\bKEY\s+TAKEAWAY\b/i,
  /\bPRIMARY\s+CLUE\b/i,
  /\bVERIFIED\s+RECORD\b/i,
  /\bLINKED\s+SIGNAL\b/i,
];

const FUZZY_TR_QUANTIFIER_RX =
  /(?:^|[^\p{L}\p{N}])(?:birkaç\s+(?:yüz|bin|on|milyon|milyar)|yüz\s+binlerce|on\s+binlerce|binlerce|milyonlarca|milyarlarca|onlarca|yüzlerce|birkaç\s+tane|sayısız)(?=$|[^\p{L}\p{N}])/giu;

const FINANCE_ONLY_SCENE_IDS = new Set([
  'revenue_split_chain',
  'hidden_cost_stack',
  'balance_ledger',
  'leaking_pipe_money',
  'leak_pipe',
]);

const OUTRO_CLOSING_RX =
  /(?:görüşmek\s+üzere|bir\s+sonraki|abone\s+ol|yorumlara|kendine\s+iyi\s+bak|takipte\s+kal|izlediğin\s+için|beğenmeyi|see\s+you\s+next|subscribe|comment\s+below|thanks\s+for\s+watching)/iu;

const SHORT_BRIDGE_OPENERS_RX =
  /^(?:ve\s+daha\s+önemlisi|peki\s+ama|peki\s+ya|peki\s+iyi\s+de|işte\s+tam\s+burada|ama\s+dur|ya\s+iyi|şimdi\s+gelelim|sonra\s+ne\s+oluyor|aslında\s+bakarsan|well|now\s+wait|and\s+more\s+importantly)[.,!?:…\s]*$/iu;

export function isFinanceSceneContext(text = '') {
  return /(?:gelir|kâr|kar\s+pay|komisyon|kesinti|maliyet|para|kira|lira|tl\b|₺|dolar|\$|borç|zarar|kazanç|kasa|bütçe|fatura|ücret|öde|revenue|profit|cost|margin|fee|split|rent|budget|income)/iu.test(
    String(text || '')
  );
}

export function isUrgencySceneContext(text = '') {
  return /(?:süre|dakika|saniye|saat|geri\s+sayım|aciliyet|acil\b|hemen|son\s+şans|dolmadan|zaman\s+baskı|timeout|countdown|urgent|minutes?|seconds?|deadline)/iu.test(
    String(text || '')
  );
}

export function hasEnoughMagnifierDetail(text = '') {
  const clean = balanceOrStripQuotes(normalizeEditorialText(text))
    .replace(/^(?:ya\s+iyi\s+de|ya\s+iyi|peki\s+ya|peki\s+ama|ve\s+daha\s+önemlisi|ama\s+dur)[,:\s]*/iu, '')
    .trim();
  const words = clean.split(/\s+/).filter((w) => w.replace(/[^a-z0-9çğıöşü]/gi, '').length >= 2);
  return words.length >= 5;
}

export function isForbiddenVerdictScene(text = '', sceneIdx = -1, totalScenes = 0) {
  const clean = balanceOrStripQuotes(normalizeEditorialText(text));
  if (!clean) return true;
  if (totalScenes >= 3 && sceneIdx >= totalScenes - 2) return true;
  if (OUTRO_CLOSING_RX.test(clean)) return true;
  if (SHORT_BRIDGE_OPENERS_RX.test(clean)) return true;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 4) return true;
  const lastNorm = words[words.length - 1].replace(/[.,!?;:…)"'”’]+$/g, '').toLocaleLowerCase('tr-TR');
  const prevNorm = (words[words.length - 2] || '').replace(/[.,!?;:…)"'”’]+$/g, '').toLocaleLowerCase('tr-TR');
  const isProtectedIdiom = lastNorm === 'üzere' && /(?:görüşmek|olmak|başlamak|bitmek)$/iu.test(prevNorm);
  if (!isProtectedIdiom && FRAGMENT_TRAILING_INCOMPLETE.has(lastNorm)) return true;
  return false;
}

export function deriveDecisionBranchFromText(text = '', lang = 'tr') {
  const clean = balanceOrStripQuotes(normalizeEditorialText(text));
  if (!clean) return null;
  const isTr = lang === 'tr';
  // Require an explicit 2-way contrast or choice in the spoken text (NEVER emit generic "Şüpheli Mesaj Geldiğinde"!)
  const splitters = [
    /\s+(?:ya\s+da|veya|yerine|aksi\s+halde|yoksa|karşısında|or\s+else|instead\s+of)\s+/iu,
    /\s+değil[,;:\s]+/iu,
  ];
  for (const rx of splitters) {
    const parts = clean.split(rx).map((p) => p.trim()).filter((p) => p.split(/\s+/).length >= 2);
    if (parts.length >= 2) {
      const b1 = cleanMidSentenceFragment(parts[0], { lang, maxWords: 5, maxChars: 34 });
      const b2 = cleanMidSentenceFragment(parts[1], { lang, maxWords: 5, maxChars: 34 });
      if (b1 && b2 && b1.toLowerCase() !== b2.toLowerCase()) {
        return {
          rootText: cleanMidSentenceFragment(clean, { lang, maxWords: 5, maxChars: 36 }),
          leftLabel: isTr ? 'SEÇENEK A' : 'PATH A',
          leftDesc: b1,
          rightLabel: isTr ? 'SEÇENEK B' : 'PATH B',
          rightDesc: b2,
        };
      }
    }
  }
  return null;
}
const PLAIN_TEXT_TEMPLATES = new Set(['headline_card', 'quote_card', 'kinetic_beat', 'callout_zoom']);
export const TEMPLATE_COOLDOWN = 3;
export const CUSTOM_SCENE_COOLDOWN = 8;
export const GEMINI_CHUNK_SIZE = 20;

const STORY_PREFERRED_TEMPLATES = new Set([
  'custom_scene', 'kinetic_beat', 'quote_card', 'headline_card', 'timeline_strip', 'rolling_counter', 'before_after_wipe', 'fork_path',
]);
const STORY_TECHNICAL_TEMPLATES = new Set([
  'code_window', 'system_map', 'document_forensics', 'spectrum_gauge',
]);
const INVESTIGATIVE_PREFERRED_TEMPLATES = new Set([
  'claim_autopsy', 'document_forensics', 'evidence_board', 'layer_peel', 'causal_chain', 'browser_card',
]);

const ALLOWED_END_VARIANTS = new Set(['goal', 'danger', 'neutral']);
const CAMERA_MOVES = ['zoom_in', 'zoom_out', 'pan_left', 'pan_right'];
const ALLOWED_CAMERA_MOVES = new Set(CAMERA_MOVES);
const ALLOWED_ACCENT_STYLES = new Set(['hand_circle', 'highlighter', 'underline', 'bracket']);
const ALLOWED_LAYOUTS = new Set(['centered', 'split_left', 'split_right']);
const ALLOWED_MASCOT_POSES = new Set(['none', 'skeptical', 'working', 'curious', 'panic', 'fleeced']);
const ALLOWED_MASCOT_ANCHORS = new Set(['bottom-right', 'bottom-left']);

// Pure narrative templates safe for fallback without ever chopping prose into fake charts/code/flows
const SAFE_NARRATIVE_TEMPLATES = ['kinetic_beat', 'quote_card', 'callout_zoom', 'headline_card'];

const UNIT_ONLY_LABELS = new Set([
  'usd', 'eur', 'gbp', 'try', 'tl', '$', '€', '£', '%', 'pct', 'percent', 'dollar', 'dollars',
  'euro', 'euros', 'unit', 'units', 'count', 'number', 'metric',
]);

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'it', 'its', 'this', 'that', 'these', 'those', 'i', 'me', 'my', 'we', 'our', 'you', 'your', 'they',
  'their', 'he', 'she', 'him', 'her', 'so', 'just', 'very', 'really', 'only', 'also', 'too', 'as',
  'into', 'about', 'then', 'than', 'when', 'while', 'where', 'how', 'what', 'who', 'which', 'will',
  'would', 'could', 'should', 'can', 'may', 'might', 'not', 'no', 'yes', 'all', 'any', 'some', 'more',
  'most', 'much', 'many', 'up', 'out', 'off', 'over', 'down', 'here', 'there', 'now', 'still', 'even',
  've', 'veya', 'ama', 'fakat', 'ancak', 'bir', 'bu', 'şu', 'o', 'de', 'da', 'ki', 'mi', 'mı', 'mu',
  'mü', 'ile', 'için', 'gibi', 'daha', 'çok', 'en', 'ben', 'sen', 'biz', 'siz', 'onlar', 'her', 'hiç',
  'olan', 'olarak', 'diye', 'kadar', 'sonra', 'önce', 'şimdi', 'artık', 'sadece', 'yani', 'çünkü',
]);

const TRAILING_DANGLE_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by',
  'my', 'your', 'our', 'his', 'her', 'their', 'its', 'into', 'onto', 'about', 'around',
  'right', 'just', 'still', 'very', 'really', 'nearly', 'almost', 'quite', 'also', 'then', 'next',
  'that', 'this', 'which', 'who', 'is', 'are', 'was', 'were', 'be', 'as', 'so',
  'bir', 'bu', 'şu', 'o', 'çok', 'daha', 'en', 'bile', 'gibi', 'için', 'ile', 've', 'veya', 'ama', 'fakat', 'de', 'da', 'ki', 'kadar',
]);

const ALLOWED_FOOTER_VISUALS = new Set(['auto', 'voice_wave', 'emblem_divider', 'micro_sketch', 'beat_dots', 'none']);

const CORPORATE_BANNED_ON_EMOTIONAL = new Set([
  'analiz', 'analysis', 'key takeaway', 'özet not', 'key excerpt', 'öne çıkan',
  'yanlış varsayım', 'zaman farkı', 'derin gerçek', 'bakış açısı',
  'riskli', 'risky', 'decision point', 'karar anı', 'karar ani',
  'editorial note', 'data breakdown', 'key beat', 'key insight', 'key point',
  'note · log', 'log', 'report', 'rapor', 'özet', 'veri',
]);

export function normalizeTone(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (ALLOWED_TONES.has(v)) return v;
  return 'auto';
}

export function normalizeIllustrativeMix(raw, tone = 'documentary') {
  const v = String(raw || '').trim().toLowerCase();
  if (ALLOWED_ILLUSTRATIVE_MIX.has(v)) return v;
  return tone === 'story' ? 'story_heavy' : 'balanced';
}

export function normalizeThemePolicy(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (ALLOWED_THEME_POLICIES.has(v)) return v;
  return 'act_blocks';
}

const DIRECTOR_TR_BADGE_MAP = {
  TOTAL: 'TOPLAM',
  SOURCE: 'KAYNAK',
  'KEY POINT': 'ANA NOKTA',
  'KEY TAKEAWAY': 'KRİTİK NOKTA',
  'KEY EXCERPT': 'ÖNE ÇIKAN',
  'KEY METRICS': 'TEMEL VERİLER',
  'KEY INSIGHT': 'ANA FİKİR',
  'DECISION POINT': 'KARAR ANI',
  CHOSEN: 'SEÇİLEN',
  RISKY: 'RİSKLİ',
  'DEAD END': 'ÇIKMAZ',
  VERIFIED: 'DOĞRULANDI',
  UNVERIFIED: 'DOĞRULANMADI',
  FALSE: 'YANLIŞ',
  PARTIAL: 'KISMİ',
  HOLDS: 'DOĞRU',
  SHAKY: 'ZAYIF',
  MISSING: 'EKSİK',
  BEFORE: 'ÖNCE',
  AFTER: 'SONRA',
  'BEFORE / AFTER': 'ÖNCE / SONRA',
  'BEFORE · BASELINE': 'ÖNCE · BAŞLANGIÇ',
  'AFTER · TRANSFORMATION': 'SONRA · DÖNÜŞÜM',
  'THE CORE': 'ÇEKİRDEK',
  CORE: 'ÇEKİRDEK',
  'THE REAL CORE': 'ASIL ÇEKİRDEK',
  'LAYER 01': 'KATMAN 01',
  'LAYER 02': 'KATMAN 02',
  'LAYER 03': 'KATMAN 03',
  'LAYER 04': 'KATMAN 04',
  COMPARISON: 'KARŞILAŞTIRMA',
  'OPTION A': 'SEÇENEK A',
  'OPTION B': 'SEÇENEK B',
  OPTION: 'SEÇENEK',
  'OLD WAY': 'ESKİ YÖNTEM',
  'NEW WAY': 'YENİ YÖNTEM',
  CAUSE: 'NEDEN',
  STEP: 'ADIM',
  TWIST: 'KIRILMA',
  EFFECT: 'SONUÇ',
  'CLAIM AUTOPSY': 'İDDİA OTOPSİSİ',
  'BENEATH THE SURFACE': 'YÜZEYİN ALTINDA',
  CONTRAST: 'KARŞILAŞTIRMA',
  'REALITY CHECK': 'GERÇEK TABLO',
  REALITY: 'GERÇEK TABLO',
  FORENSIC: 'TEKNİK ANALİZ',
  'FORENSIC NOTE': 'TEKNİK ANALİZ',
  'DOCUMENT EXCERPT': 'BELGE KESİTİ',
  'INTERNAL RECORD': 'KAYIT KESİTİ',
  'SMS NOTIFICATION': 'SMS BİLDİRİMİ',
  'SMS MESSAGE': 'SMS BİLDİRİMİ',
  MESSAGE: 'MESAJ',
  EMAIL: 'E-POSTA',
  REPORT: 'RAPOR',
  'SYSTEM LOG': 'SİSTEM KAYDI',
  'TERMS OF SERVICE': 'SÖZLEŞME',
  EVIDENCE: 'KANIT',
  'EVIDENCE BOARD': 'KANIT PANOSU',
  'SYSTEM MAP': 'SİSTEM AKIŞI',
  ARCHITECTURE: 'SİSTEM MİMARİSİ',
  'FEEDBACK LOOP': 'DÖNGÜ',
  TRANSFORMATION: 'DÖNÜŞÜM',
  'DOMINO EFFECT': 'ZİNCİRLEME ETKİ',
  'THE RULES': 'KURALLAR',
  'THE PLAN': 'PLAN',
  'THE GOAL': 'HEDEF',
  PROGRESS: 'İLERLEME',
  'TARGET PROGRESS': 'HEDEF İLERLEME',
  'FUND PROGRESS': 'HEDEF İLERLEME',
  'STARTING AT ZERO': 'SIFIRDAN BAŞLIYOR',
  AVOID: 'RİSKLİ',
  PSYCHOLOGY: 'PSİKOLOJİ',
  PROTECTION: 'KORUNMA',
  SCALE: 'ÖLÇEK',
  COUNT: 'SAYI',
  METRIC: 'VERİ',
  AMOUNT: 'TUTAR',
  RATE: 'ORAN',
  TARGET: 'HEDEF',
  CURRENT: 'MEVCUT',
  GOAL: 'HEDEF',
  FOCUS: 'ODAK',
  ALERT: 'UYARI',
  NOTE: 'NOT',
  OUTRO: 'SONUÇ',
  'EDITORIAL NOTE': 'PERDE ARKASI',
  'DATA COMPARISON': 'VERİ KIYASI',
  'DATA BREAKDOWN': 'VERİ ANALİZİ',
  'DATA FLOW': 'VERİ AKIŞI',
  TIMELINE: 'ZAMAN ÇİZELGESİ',
  WORKFLOW: 'SİSTEM AKIŞI',
  TREND: 'EĞİLİM',
  'RISK LEVEL': 'RİSK SEVİYESİ',
  SUMMARY: 'KRİTİK NOKTA',
  INSIGHT: 'PERDE ARKASI',
  ANALYSIS: 'TEKNİK DETAY',
  MYTH: 'EFSANE',
  FACT: 'GERÇEK',
};

const TR_CONTEXTUAL_KICKER_POOL = [
  'KRİTİK NOKTA',
  'PERDE ARKASI',
  'PSİKOLOJİ',
  'SİSTEM AKIŞI',
  'TEKNİK DETAY',
  'GERÇEK TABLO',
  'KORUNMA',
  'ÖLÇEK',
  'VERİ',
];

function pickContextualTrKicker(text, recentKickers = [], fallbackIdx = 0) {
  const s = String(text || '').toLocaleLowerCase('tr-TR');
  const prefs = [];
  if (/(psikoloji|korku|panik|acele|refleks|insan|zihin|beyin|şüphe|güven|panikle|duygu)/iu.test(s)) prefs.push('PSİKOLOJİ');
  if (/(korun|kural|önlem|kontrol|doğrula|tıklama|uygulama|şifre|güvenlik|kalkan)/iu.test(s)) prefs.push('KORUNMA');
  if (/(sistem|panel|sunucu|bot|otomatik|algoritma|altyapı|ağ|domain|url|sunucusu|yazılım|kod)/iu.test(s)) prefs.push('SİSTEM AKIŞI', 'TEKNİK DETAY');
  if (/(yüz bin|100\.000|milyon|binlerce|ölçek|oran|huni|yüzde|%)/iu.test(s)) prefs.push('ÖLÇEK', 'VERİ');
  if (/(gerçek|aslında|sanılan|aksine|görünürde|gizli|perde|arkada|arka plan)/iu.test(s)) prefs.push('PERDE ARKASI', 'GERÇEK TABLO');
  if (/(tl|₺|dolar|\$|lira|tutar|ücret|fiyat|para|hesap|kart)/iu.test(s)) prefs.push('VERİ', 'KRİTİK NOKTA');

  const recentSet = new Set(recentKickers.map((k) => String(k || '').toUpperCase()));
  for (const cand of prefs) {
    if (!recentSet.has(cand)) return cand;
  }
  for (let offset = 0; offset < TR_CONTEXTUAL_KICKER_POOL.length; offset++) {
    const cand = TR_CONTEXTUAL_KICKER_POOL[(fallbackIdx + offset) % TR_CONTEXTUAL_KICKER_POOL.length];
    if (!recentSet.has(cand)) return cand;
  }
  return TR_CONTEXTUAL_KICKER_POOL[fallbackIdx % TR_CONTEXTUAL_KICKER_POOL.length];
}

export function localizeDirectorBadge(text, lang = 'en') {
  const clean = normalizeEditorialText(text);
  if (!clean || lang !== 'tr') return clean;
  const key = clean.toUpperCase();
  if (DIRECTOR_TR_BADGE_MAP[key]) return DIRECTOR_TR_BADGE_MAP[key];
  // Catch common English compound labels like "SMS ALERT", "KEY CLAUSE", "REALITY VS MYTH"
  if (/^SMS\b/i.test(clean) && /ALERT|MSG|MESSAGE|NOTIF/i.test(clean)) return 'SMS BİLDİRİMİ';
  if (/^STEP\s+\d+/i.test(clean)) return clean.replace(/^STEP/i, 'ADIM').toUpperCase();
  return clean;
}

/**
 * Eliminates dark <-> light ping-pong strobe across scenes:
 * - cohesive_light: 100% newsprint
 * - cohesive_dark:  100% dark_slate
 * - act_blocks:     keeps every theme act >= 3 consecutive scenes (<= 2 switches on 60-90s videos),
 *                   story opens warm light (newsprint), investigative/documentary opens dark_slate.
 */
export function enforceThemeContinuity(scenes, { themePolicy = 'act_blocks', tone = 'documentary' } = {}) {
  const policy = normalizeThemePolicy(themePolicy);
  const gfxIndices = [];
  for (let i = 0; i < scenes.length; i++) {
    if (scenes[i] && scenes[i].template !== 'broll_placeholder') {
      gfxIndices.push(i);
    }
  }
  const gCount = gfxIndices.length;
  if (gCount === 0) return scenes;

  if (policy === 'cohesive_light' || policy === 'cohesive_dark') {
    const fixed = policy === 'cohesive_light' ? 'newsprint' : 'dark_slate';
    for (const idx of gfxIndices) {
      scenes[idx].props = { ...(scenes[idx].props || {}), theme: fixed };
    }
    return scenes;
  }

  // act_blocks: story starts warm newsprint, investigative/documentary starts dark_slate
  const opening = tone === 'story' ? 'newsprint' : 'dark_slate';
  const opposite = opening === 'newsprint' ? 'dark_slate' : 'newsprint';
  const assigned = new Array(gCount).fill(opening);

  if (gCount >= 6 && gCount <= 9) {
    const act1Len = Math.max(3, Math.ceil(gCount * 0.5));
    for (let k = act1Len; k < gCount; k++) assigned[k] = opposite;
  } else if (gCount >= 10) {
    const act1Len = Math.max(3, Math.round(gCount * 0.34));
    const act2Len = Math.max(4, Math.round(gCount * 0.38));
    const act3Start = act1Len + act2Len;
    const act3Len = gCount - act3Start;
    for (let k = act1Len; k < Math.min(gCount, act3Start); k++) assigned[k] = opposite;
    if (act3Len >= 3) {
      for (let k = act3Start; k < gCount; k++) assigned[k] = opening;
    } else {
      // Absorb short tail (< 3) into Act 2 so ZERO 1-2 scene islands ever exist
      for (let k = act3Start; k < gCount; k++) assigned[k] = opposite;
    }
  }

  // Post-process island guard: absorb any run < 3 into its preceding neighbor
  if (gCount >= 3) {
    let changed = true;
    let guard = 0;
    while (changed && guard < 6) {
      changed = false;
      guard++;
      let rStart = 0;
      while (rStart < gCount) {
        let rEnd = rStart + 1;
        while (rEnd < gCount && assigned[rEnd] === assigned[rStart]) rEnd++;
        const rLen = rEnd - rStart;
        if (rLen < 3) {
          const fillTheme = rStart > 0 ? assigned[rStart - 1] : assigned[rEnd] || opening;
          for (let k = rStart; k < rEnd; k++) assigned[k] = fillTheme;
          changed = true;
          break;
        }
        rStart = rEnd;
      }
    }
  }

  for (let k = 0; k < gCount; k++) {
    const idx = gfxIndices[k];
    const isActTransition = k > 0 && assigned[k] !== assigned[k - 1];
    scenes[idx].props = {
      ...(scenes[idx].props || {}),
      theme: assigned[k],
      ...(isActTransition ? { hatchWipe: 'in', hatchWipeDurSec: 0.28 } : {}),
    };
  }
  return scenes;
}

function isEmotionalOrPersonalTone(text = '') {
  const s = String(text || '').toLocaleLowerCase('tr-TR');
  return /\b(sevmek|sevgi|aşk|kalp|anı|anılar|hatıra|gözlerin|evim|yıllar|büyümek|özlem|hayatım|birlikte|tanımak|tanımakmış|seçtim|sensiz|seninle|hüzün|mutluluk|umut|eve|aitmiş|kırılınca|yorulunca|love|heart|memory|memories|growing up|together|home|forever|miss you|promise|feel|feeling|soul|tender|goodbye)\b/i.test(s);
}

export function detectScriptTone(fullScript = '') {
  const s = String(fullScript || '').toLocaleLowerCase('tr-TR');
  if (!s.trim()) return 'documentary';
  const storyMatches = (
    s.match(/\b(sevmek|sevgi|aşk|kalp|anı|anılar|hatıra|gözlerin|evim|eve|yıllar|büyümek|özlem|hayatım|birlikte|tanımak|tanımakmış|seçtim|sensiz|seninle|hüzün|mutluluk|umut|aitmiş|kırılınca|yorulunca|hayallerimiz|korkularımız|love|heart|memory|memories|growing up|together|home|forever|miss you|promise|feel|feeling|soul|tender|goodbye|wedding|girlfriend|family)\b/gi) || []
  ).length;
  const invMatches = (
    s.match(/\b(claim|debunk|scam|fraud|autopsy|evidence|clue|clues|terms of service|contract|exposed|investigation|myth|unverified|cover.?up|fact.?check|iddia|kanıt|ipucu|yalan|sözde|çürüt|belge|sözleşme|araştırma)\b/gi) || []
  ).length;
  const techMatches = (
    s.match(/\b(api|ffmpeg|playwright|whisper|server|database|code|script|javascript|python|css|html|json|worker|pipeline|architecture|algorithm|benchmark|gpu|cpu|model|prompt|kod|sunucu|mimari)\b/gi) || []
  ).length;

  if (storyMatches >= 3 && storyMatches >= techMatches && storyMatches >= invMatches) return 'story';
  if (invMatches >= 3 && invMatches > techMatches) return 'investigative';
  return 'documentary';
}

export function normalizeDirectorCurrency(str) {
  let s = String(str || '');
  if (!s) return '';
  s = s.replace(/₺\s*([\d.,]+(?:\s*(?:bin|milyon|milyar|K|M|B))?)\s*(?:TL|₺)\b/giu, '$1 TL');
  s = s.replace(/₺\s*₺/g, '₺');
  s = s.replace(/\bTL\s+TL\b/giu, 'TL');
  return s;
}

function formatLocaleNumberInText(text, lang = 'en') {
  const s = normalizeDirectorCurrency(String(text || ''));
  if (!s) return '';
  if (lang === 'tr') {
    let out = s.replace(/(^|[\s(₺$€£])(\d{1,3}(?:,\d{3})+)(?=$|[\s.,!?;:…)%'"”’])/g, (m, pre, digits) => {
      return `${pre}${digits.replace(/,/g, '.')}`;
    });
    out = out.replace(/(^|[\s(₺$€£])(\d{4,})(?=$|[\s.,!?;:…)%'"”’])/g, (m, pre, digits) => {
      const n = Number(digits);
      if (digits.length === 4 && n >= 1900 && n <= 2099) return m;
      return `${pre}${n.toLocaleString('tr-TR')}`;
    });
    return normalizeDirectorCurrency(out);
  }
  return normalizeDirectorCurrency(s.replace(/(^|[\s($€£₺])(\d{4,})(?=$|[\s.,!?;:…)%'"”’])/g, (m, pre, digits) => {
    const n = Number(digits);
    if (digits.length === 4 && n >= 1900 && n <= 2099) return m;
    return `${pre}${n.toLocaleString('en-US')}`;
  }));
}

export function capitalizeSentenceStart(text = '', lang = 'en') {
  const s = normalizeEditorialText(text);
  if (!s) return '';
  // Preserve code/CLI/URL/domain identifiers at start
  if (/^(https?:\/\/|www\.|npm\b|node\b|ffmpeg\b|[a-z0-9_-]+\.[a-z]{2,4}\b)/i.test(s)) return s;
  const isTr = lang === 'tr' || /[çğıöşüÇĞİÖŞÜ]/.test(s);
  return s.replace(/^([^a-zA-ZçğıöşüÇĞİÖŞÜ]*)([a-zçğıöşü])/, (_, pre, ch) => {
    return `${pre}${ch.toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US')}`;
  });
}

export function normalizeDensity(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (ALLOWED_DENSITIES.has(v)) return v;
  return 'full';
}

/**
 * Normalizes whitespace and removes stray spaces before punctuation ("After Effects ." -> "After Effects.").
 */
export function normalizeEditorialText(text) {
  return String(text || '')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:…])/g, '$1')
    .replace(/([(\[“‘])\s+/g, '$1')
    .replace(/\s+([)\]”’])/g, '$1')
    .trim();
}

/**
 * Truncates text STRICTLY at word boundaries (NEVER mid-word like "everyone i...").
 * Strips dangling trailing stopwords/connectors cleanly.
 */
export function truncateAtWordBoundary(text, maxChars = 60, { maxWords = null } = {}) {
  const clean = normalizeEditorialText(text);
  if (!clean) return '';
  let words = clean.split(' ').filter(Boolean);
  const origLen = words.length;
  if (Number.isInteger(maxWords) && maxWords > 0 && words.length > maxWords) {
    words = words.slice(0, maxWords);
  }
  const kept = [];
  let len = 0;
  for (const w of words) {
    const addLen = kept.length === 0 ? w.length : w.length + 1;
    if (len + addLen > maxChars && kept.length > 0) break;
    kept.push(w);
    len += addLen;
  }
  const wasTrimmed = kept.length < origLen;
  const endsWithSentencePunct = /[.!?…]["'”’)\]]*$/.test(kept[kept.length - 1] || '');
  // Strip up to 4 trailing weak/dangling words if truncated OR if raw fragment hangs without sentence punctuation
  if (wasTrimmed || !endsWithSentencePunct) {
    let stripped = 0;
    while (
      kept.length > 2 &&
      stripped < 4 &&
      TRAILING_DANGLE_WORDS.has(kept[kept.length - 1].toLocaleLowerCase('tr-TR').replace(/[.,!?;:…\-–—"'”’)\]]+$/g, ''))
    ) {
      kept.pop();
      stripped++;
    }
  }
  return normalizeEditorialText(kept.join(' ').replace(/[,;:\-–—]+$/g, ''));
}

function getDensityBounds(total, density) {
  const d = normalizeDensity(density);
  if (d === 'full') {
    return { min: total, target: total, max: total, allowBroll: false };
  }
  if (d === 'high') {
    const target = Math.max(1, Math.min(total, Math.round(total * 0.75)));
    const min = Math.max(1, Math.min(total, Math.floor(total * 0.7)));
    const max = Math.max(target, Math.min(total, Math.ceil(total * 0.82)));
    return { min, target, max, allowBroll: true };
  }
  const target = total <= 2 ? 1 : Math.max(2, Math.min(total - 1, Math.round(total * 0.45)));
  const min = total <= 2 ? 1 : Math.max(1, Math.floor(total * 0.38));
  const max = total <= 2 ? 1 : Math.max(target, Math.min(total - 1, Math.round(total * 0.52)));
  return { min, target, max, allowBroll: true };
}

function inferMascotReaction(scene, lang = 'en') {
  const isTr = lang === 'tr';
  const text = String(scene?.scriptExcerpt || '').trim();
  const lower = text.toLocaleLowerCase('tr-TR');
  const tpl = scene?.template || '';
  const props = scene?.props || {};

  if (isDangerTone(text) || /\b(panic|broken|bug|error|exploded|fail|failed|hata|patla|yandı|panik)\b/i.test(lower)) {
    return { pose: 'panic', anchor: 'bottom-right', scale: 0.32, note: isTr ? 'Bu hiç iyi değil.' : 'Not great.', enterDelaySec: 0.25 };
  }
  if (
    /\b(zero dollars|at zero|still at zero|\$0|broke|loss|lost|no money|sıfır dolar|beş parasız|zarar|kaybet)\b/i.test(lower) ||
    (tpl === 'rolling_counter' && Number(props.toValue ?? props.endValue) === 0) ||
    (tpl === 'progress_meter' && Number(props.current) === 0)
  ) {
    return { pose: 'fleeced', anchor: 'bottom-right', scale: 0.32, note: isTr ? 'Hâlâ sıfırdayız.' : 'Still at $0.', enterDelaySec: 0.25 };
  }
  if (/\b(test|build|built|ai |web project|engine|code|coding|tool|scratch|kur|deney|kod|araç)\b/i.test(lower) || tpl === 'process_flow' || tpl === 'timeline_strip') {
    return { pose: 'working', anchor: 'bottom-right', scale: 0.32, note: isTr ? 'Canlı testteyiz.' : 'Testing live.', enterDelaySec: 0.25 };
  }
  if (tpl === 'callout_zoom' || tpl === 'quote_card' || tpl === 'stat_grid' || /\b(rule|proof|report|only one|wait|weird|strange|garip|tuhaf|kural|belge)\b/i.test(lower)) {
    return { pose: 'curious', anchor: 'bottom-left', scale: 0.32, note: isTr ? 'Bir dakika?' : 'Wait. What?', enterDelaySec: 0.25 };
  }
  return { pose: 'skeptical', anchor: 'bottom-right', scale: 0.32, note: isTr ? 'Emin misin?' : 'Really?', enterDelaySec: 0.25 };
}

function sanitizeMascotProp(rawMascot) {
  if (!rawMascot || typeof rawMascot !== 'object') return undefined;
  const pose = String(rawMascot.pose || 'none').trim().toLowerCase();
  if (!ALLOWED_MASCOT_POSES.has(pose) || pose === 'none') return undefined;
  const anchor = ALLOWED_MASCOT_ANCHORS.has(String(rawMascot.anchor || '').toLowerCase())
    ? String(rawMascot.anchor).toLowerCase()
    : pose === 'curious'
      ? 'bottom-left'
      : 'bottom-right';
  const rawScale = Number(rawMascot.scale);
  const scale = Number.isFinite(rawScale) ? Math.max(0.2, Math.min(0.42, rawScale)) : 0.32;
  const rawDelay = Number(rawMascot.enterDelaySec);
  const enterDelaySec = Number.isFinite(rawDelay) ? Math.max(0, Math.min(2, rawDelay)) : 0.25;
  const note = shortenLabel(rawMascot.note || '', 5, 36);
  return { pose, anchor, scale, note, enterDelaySec };
}

export const KNOWN_BRAND_CATALOG = [
  { key: 'bmw', display: 'BMW' },
  { key: 'toyota', display: 'TOYOTA' },
  { key: 'ford', display: 'FORD' },
  { key: 'nvidia', display: 'NVIDIA' },
  { key: 'mercedes', display: 'MERCEDES' },
  { key: 'audi', display: 'AUDI' },
  { key: 'volkswagen', display: 'VW' },
  { key: 'tesla', display: 'TESLA' },
  { key: 'porsche', display: 'PORSCHE' },
  { key: 'honda', display: 'HONDA' },
  { key: 'hyundai', display: 'HYUNDAI' },
  { key: 'kia', display: 'KIA' },
  { key: 'volvo', display: 'VOLVO' },
  { key: 'fiat', display: 'FIAT' },
  { key: 'renault', display: 'RENAULT' },
  { key: 'peugeot', display: 'PEUGEOT' },
  { key: 'byd', display: 'BYD' },
  { key: 'nissan', display: 'NISSAN' },
  { key: 'chery', display: 'CHERY' },
  { key: 'togg', display: 'TOGG' },
  { key: 'apple', display: 'APPLE' },
  { key: 'amd', display: 'AMD' },
  { key: 'intel', display: 'INTEL' },
  { key: 'samsung', display: 'SAMSUNG' },
  { key: 'google', display: 'GOOGLE' },
  { key: 'openai', display: 'OPENAI' },
  { key: 'youtube', display: 'YOUTUBE' },
  { key: 'tiktok', display: 'TIKTOK' },
  { key: 'instagram', display: 'INSTAGRAM' },
  { key: 'meta', display: 'META' },
  { key: 'amazon', display: 'AMAZON' },
  { key: 'microsoft', display: 'MICROSOFT' },
  { key: 'netflix', display: 'NETFLIX' },
  { key: 'ferrari', display: 'FERRARI' },
  { key: 'mazda', display: 'MAZDA' },
  { key: 'subaru', display: 'SUBARU' },
  { key: 'lexus', display: 'LEXUS' },
];

const EN_WORD_NUMS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
};

function getCurrentYearStr() {
  return String(new Date().getFullYear());
}

function formatShortNumber(num, prefix = '', suffix = '') {
  const abs = Math.abs(num);
  let body;
  if (abs >= 1_000_000_000) body = `${Number((num / 1_000_000_000).toFixed(1))}B`;
  else if (abs >= 1_000_000) body = `${Number((num / 1_000_000).toFixed(1))}M`;
  else if (abs >= 10_000) body = `${Number((num / 1_000).toFixed(1)).toString().replace(/\.0$/, '')}K`;
  else body = num.toLocaleString('en-US');
  return `${prefix}${body}${suffix}`;
}

function shortenLabel(text, maxWords = 4, maxChars = 34) {
  const clean = normalizeEditorialText(text).replace(/["""''.,!?;:]+$/g, '').trim();
  if (!clean) return '';
  return truncateAtWordBoundary(clean, maxChars, { maxWords });
}

function extractContentWords(text) {
  return normalizeEditorialText(text)
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-z0-9çğıöşü.$%-]+/gi, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[.,!?;:'"()-]+|[.,!?;:'"()-]+$/g, ''))
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

export function toTitlePhrase(text, maxWords = 4, maxChars = 28) {
  const clean = shortenLabel(text, maxWords, maxChars);
  if (!clean) return '';
  // V3.8 Bug 4 Fix: Turkish Unicode-safe word boundary (fixes SıRadan / NasıL bug caused by ASCII \b on ı/ş/ğ/ç/ö/ü!)
  const isTr = /[çğıöşüÇĞİÖŞÜ]/.test(clean);
  return clean.replace(/(^|[\s(\["'“‘—–-])([a-zçğıöşü])/gu, (_, pre, ch) =>
    `${pre}${ch.toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US')}`
  );
}

/**
 * Picks a clean editorial category tag (never stopword-chopped nonsense like "TRAP EVERY" or "PAY GENERIC").
 */
function pickCategoryTag(excerpt = '') {
  const l = String(excerpt || '').toLocaleLowerCase('tr-TR');
  const isTrText = /[çğıöşü]|\b(ve|bir|bu|için|ama|ile|değil|hesap|banka|para|dosya|ceza|kural|hata|bölüm|sistem)\b/iu.test(l);
  if (isTrText) {
    if (/\b(bölüm)\b/iu.test(l)) return 'BÖLÜM NOTU';
    if (/\b(kural|kanun|madde|tck)\b/iu.test(l)) return 'TEMEL KURAL';
    if (/\b(hata|açık|sorun)\b/iu.test(l)) return 'TEKNİK HATA';
    if (/\b(para|bütçe|gelir|komisyon|tutar|tl|lira)\b/iu.test(l)) return 'FİNANS';
    if (/\b(risk|tehlike|ceza|tuzak)\b/iu.test(l)) return 'RİSK ANALİZİ';
    if (/\b(fark|yerine|aksine)\b/iu.test(l)) return 'KARŞILAŞTIRMA';
    return 'KRİTİK ÖZET';
  }
  if (/\b(episode)\b/i.test(l)) return 'EPISODE LOG';
  if (/\b(rule|constraint)\b/i.test(l)) return 'THE RULE';
  if (/\b(bug|error|crash|fix|broken)\b/i.test(l)) return 'SYSTEM ISSUE';
  if (/\b(code|script|api|whisper|ffmpeg|playwright|rough\.js|engine|render)\b/i.test(l)) return 'ENGINEERING';
  if (/\b(dollar|\$|fund|budget|cost|price|revenue|payout|stripe)\b/i.test(l)) return 'FINANCE';
  if (/\b(follower|views|likes|x\.com|youtube|tiktok|twitter|post|viral|audience)\b/i.test(l)) return 'SOCIAL';
  if (/\b(goal|target|plan|challenge|roadmap|30 days)\b/i.test(l)) return 'THE PLAN';
  if (/\b(risk|fail|hard|impossible|problem|issue|drift)\b/i.test(l)) return 'REALITY CHECK';
  if (/\b(instead|versus|vs\.?|compare|difference)\b/i.test(l)) return 'CONTRAST';
  return 'KEY POINT';
}

function pickExplicitDateOrDay(excerpt = '') {
  const s = String(excerpt || '');
  const ep = s.match(/\b(episode\s+\d+|day\s+\d+|week\s+\d+|phase\s+\d+)\b/i);
  if (ep) return ep[1].toUpperCase();
  const yr = extractYearsFromSentence(s);
  if (yr.length > 0) return String(yr[0]);
  return '';
}

function extractGroundedClauses(text, maxItems = 4) {
  const clean = normalizeEditorialText(text);
  if (!clean) return [];
  const rawParts = clean
    .split(/(?:[,;:—–]|\s+(?:and|or|but|then|instead of|while|versus|vs\.?|ve|veya|ama|fakat|sonra)\s+)/i)
    .map((p) => p.replace(/^["'“”‘’(\s]+|["'“”‘’).!?;:\s]+$/g, '').trim())
    .filter((p) => p.split(/\s+/).filter(Boolean).length >= 2);
  return rawParts.slice(0, maxItems).map((p) => truncateAtWordBoundary(p, 34, { maxWords: 5 }));
}

function isDangerTone(text) {
  const lower = String(text || '').toLocaleLowerCase('tr-TR');
  const dangerWords = [
    'crisis', 'recall', 'fire', 'crash', 'warning', 'danger', 'scandal', 'lawsuit', 'bankrupt',
    'collapse', 'fail', 'broken', 'bug', 'error', 'kriz', 'yangın', 'tehlike', 'uyarı',
    'geri çağır', 'çöküş', 'skandal', 'felaket', 'yasak', 'hata',
  ];
  return dangerWords.some((w) => lower.includes(w));
}

function isGoalTone(text) {
  const lower = String(text || '').toLocaleLowerCase('tr-TR');
  const goalWords = [
    'goal', 'target', 'fund', 'challenge', 'build', 'grow', 'growth', 'launch', 'roadmap',
    'milestone', 'wedding', 'experiment', 'hedef', 'büyüme', 'meydan okuma', 'plan', 'başarı', 'kazan',
  ];
  return goalWords.some((w) => lower.includes(w));
}

function sanitizeContextualDate(rawDate, excerpt = '', fullScript = '') {
  const val = normalizeEditorialText(rawDate);
  if (!val) return '';
  const sourceText = `${excerpt || ''} ${fullScript || ''}`.toLocaleLowerCase('tr-TR');
  const scriptYears = new Set(extractYearsFromSentence(sourceText).map(String));

  // Catch any fabricated year or Month + Year (e.g., "MARCH 2026", "2024", "OCAK 2026") not spoken in script!
  const yearMatches = val.match(/\b(19|20)\d{2}\b/g) || [];
  for (const y of yearMatches) {
    if (!scriptYears.has(y)) return '';
  }
  const monthRx = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)\b/gi;
  const monthMatches = val.match(monthRx) || [];
  if (monthMatches.length > 0) {
    const anySpoken = monthMatches.some((m) => sourceText.includes(m.toLowerCase()));
    if (!anySpoken) return '';
  }
  return val;
}

/**
 * Infers a clean contextual semantic label (NEVER "USD" / "%") near a matched number inside a sentence.
 */
function inferMetricContextLabel(sentence, matchIndex, fallbackLabel = '') {
  const before = sentence.slice(Math.max(0, matchIndex - 32), matchIndex).toLowerCase();
  const after = sentence.slice(matchIndex, Math.min(sentence.length, matchIndex + 36)).toLowerCase();
  const window = `${before} ${after}`;

  if (/\b(goal|target|needed|wedding fund|hedef)\b/.test(window)) return 'GOAL';
  if (/\b(current|right now|today|started|made|still at|mevcut|şu an)\b/.test(window)) return 'CURRENT';
  if (/\b(before|old|previous|used to|önce|eski)\b/.test(window)) return 'BEFORE';
  if (/\b(after|new|now|parallel|sonra|yeni)\b/.test(window)) return 'AFTER';
  if (/\b(cost|spend|spent|paid|expense|maliyet)\b/.test(window)) return 'COST';
  if (/\b(revenue|earned|payout|profit|income|gelir)\b/.test(window)) return 'REVENUE';
  if (/\b(save|saved|faster|cut|reduction)\b/.test(window)) return 'SAVED';
  if (fallbackLabel && !UNIT_ONLY_LABELS.has(fallbackLabel.toLowerCase())) return fallbackLabel;
  return '';
}

export function extractMetricsFromSentence(sentence) {
  const s = normalizeEditorialText(sentence);
  const found = [];

  // 1) Currency digits: "$10,000", "$500", "€2,000", "$10K", "$1.5M", "$0", "$10.50"
  const currDigitRx = /([€£$])\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|milyar|billion|milyon|million|bin|thousand)?\b/gi;
  let m;
  while ((m = currDigitRx.exec(s)) !== null) {
    const prefix = m[1];
    const unit = (m[3] || '').toLowerCase();
    const rawNum = Number(m[2].replace(/,/g, ''));
    if (!Number.isFinite(rawNum)) continue;
    let mult = 1;
    if (unit === 'b' || unit === 'milyar' || unit === 'billion') mult = 1_000_000_000;
    else if (unit === 'm' || unit === 'milyon' || unit === 'million') mult = 1_000_000;
    else if (unit === 'k' || unit === 'bin' || unit === 'thousand') mult = 1_000;
    const val = mult > 1 ? Math.round(rawNum * mult) : rawNum;
    const isInt = Number.isInteger(val);
    const semanticLabel = inferMetricContextLabel(s, m.index, val === 0 ? 'CURRENT' : 'AMOUNT');
    found.push({
      toValue: val,
      prefix,
      suffix: '',
      decimals: isInt ? 0 : 2,
      unitType: 'currency',
      metricKey: `currency:${val}`,
      shortLabel: formatShortNumber(val, prefix),
      badge: semanticLabel || (val === 0 ? 'CURRENT' : 'AMOUNT'),
      raw: m[0],
      kind: 'currency',
    });
  }

  // 1b) Explicit zero-currency phrases
  if (/\b(zero\s+(?:dollars?|bucks?|revenue|income|made)|still\s+at\s+zero|sıfır\s+(?:dolar|tl|lira|gelir))\b/i.test(s)) {
    if (!found.some((f) => f.toValue === 0 && f.unitType === 'currency')) {
      found.push({
        toValue: 0,
        prefix: '$',
        suffix: '',
        decimals: 0,
        unitType: 'currency',
        metricKey: 'currency:0',
        shortLabel: '$0',
        badge: 'CURRENT',
        raw: 'zero dollars',
        kind: 'currency',
      });
    }
  }

  // 1c) Turkish currency digits (dot-thousands & scaled): "38.500 TL", "₺38.500", "15 TL", "50 bin TL", "1.500.000 lira"
  const trCurrRx =
    /(?:₺\s*(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)|(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(bin|milyon|milyar)?\s*(?:TL|₺|lira)(?=$|[^\p{L}\p{N}]))/giu;
  while ((m = trCurrRx.exec(s)) !== null) {
    const rawStr = m[1] || m[2];
    const unit = (m[3] || '').toLowerCase();
    if (!rawStr) continue;
    // Dot followed by 3 digits is Turkish thousands separator ("38.500", "1.500.000"); comma is decimal ("15,50")
    const normalized = /\.\d{3}(?!\d)/.test(rawStr)
      ? rawStr.replace(/\./g, '').replace(',', '.')
      : rawStr.replace(',', '.');
    const baseNum = Number(normalized);
    if (!Number.isFinite(baseNum) || baseNum < 0) continue;
    let mult = 1;
    if (unit === 'milyar') mult = 1_000_000_000;
    else if (unit === 'milyon') mult = 1_000_000;
    else if (unit === 'bin') mult = 1_000;
    const val = mult > 1 ? Math.round(baseNum * mult) : baseNum;
    const isInt = Number.isInteger(val);
    if (!found.some((f) => f.toValue === val && f.unitType === 'currency')) {
      found.push({
        toValue: val,
        prefix: '',
        suffix: ' TL',
        decimals: isInt ? 0 : 2,
        unitType: 'currency',
        metricKey: `currency_tr:${val}`,
        shortLabel: `${val.toLocaleString('tr-TR')} TL`,
        badge: inferMetricContextLabel(s, m.index, 'TUTAR'),
        raw: m[0],
        kind: 'currency',
      });
    }
  }

  // 2) English spelled-out scaled numbers
  const enWordScaledRx =
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\s+(thousand|million|billion)(?:\s+(dollars?|euros?|bucks?|followers?|subscribers?|users?|views?|vehicles?|cars?))?\b/gi;
  while ((m = enWordScaledRx.exec(s)) !== null) {
    const base = EN_WORD_NUMS[m[1].toLowerCase()];
    const unit = m[2].toLowerCase();
    const noun = (m[3] || '').toLowerCase();
    if (!Number.isFinite(base)) continue;
    const mult = unit === 'billion' ? 1_000_000_000 : unit === 'million' ? 1_000_000 : 1_000;
    const toValue = Math.round(base * mult);
    const isDollar = noun.startsWith('dollar') || noun.startsWith('buck');
    const isEuro = noun.startsWith('euro');
    const prefix = isDollar ? '$' : isEuro ? '€' : '';
    const unitType = isDollar || isEuro ? 'currency' : noun || 'count';
    const badge = isDollar
      ? inferMetricContextLabel(s, m.index, 'TARGET')
      : noun
        ? noun.replace(/s$/, '').toUpperCase() + 'S'
        : 'TOTAL';
    if (!found.some((f) => f.toValue === toValue)) {
      found.push({
        toValue,
        prefix,
        suffix: '',
        decimals: 0,
        unitType,
        metricKey: `${unitType}:${toValue}`,
        shortLabel: formatShortNumber(toValue, prefix),
        badge,
        raw: m[0],
        kind: isDollar || isEuro ? 'currency' : 'scaled',
      });
    }
  }

  // 2b) V4.3/V4.4 Full Compound Turkish Spoken Number Parser
  //     Masks fuzzy Turkish quantifiers ("yüz binlerce", "on binlerce", "birkaç bin", "binlerce", "milyonlarca", "onlarca", "yüzlerce", "birkaç yüz")
  //     so they NEVER turn into bogus exact metrics like 100, 99, 10 or 1.000!
  const sCompoundSafe = s.replace(FUZZY_TR_QUANTIFIER_RX, ' ');
  const TR_UNIT_VALS = {
    sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9,
  };
  const TR_TEN_VALS = {
    on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90,
  };
  const TR_SCALE_VALS = {
    yüz: 100, bin: 1000, milyon: 1_000_000, milyar: 1_000_000_000,
  };
  const trCompoundRx =
    /(?:^|[^\p{L}\p{N}])((?:sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|bin|milyon|milyar)(?:\s+(?:sıfır|bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|bin|milyon|milyar))*)(?:\s+(tl|lira|dolar|euro|kişi|kurban|mesaj|sms|kullanıcı|hesap|dosya|dava|mağdur|yıl|ay|gün))?(?=$|[^\p{L}\p{N}])/giu;
  while ((m = trCompoundRx.exec(sCompoundSafe)) !== null) {
    const rawPhrase = m[1].trim();
    const tokens = rawPhrase.toLocaleLowerCase('tr-TR').split(/\s+/).filter(Boolean);
    const noun = (m[2] || '').toLocaleLowerCase('tr-TR');
    // Skip bare single-word "bir" (Turkish indefinite article "a/an") unless followed by currency
    if (tokens.length === 1 && tokens[0] === 'bir' && !['tl', 'lira', 'dolar', 'euro'].includes(noun)) continue;
    const hasScale = tokens.some((tk) => tk in TR_SCALE_VALS);
    if (!hasScale && tokens.length < 2 && !noun) continue;

    let total = 0;
    let current = 0;
    let valid = true;
    for (const tk of tokens) {
      if (tk in TR_UNIT_VALS) {
        current += TR_UNIT_VALS[tk];
      } else if (tk in TR_TEN_VALS) {
        current += TR_TEN_VALS[tk];
      } else if (tk === 'yüz') {
        current = (current === 0 ? 1 : current) * 100;
      } else if (tk === 'bin' || tk === 'milyon' || tk === 'milyar') {
        const mult = TR_SCALE_VALS[tk];
        total += (current === 0 ? 1 : current) * mult;
        current = 0;
      } else {
        valid = false;
        break;
      }
    }
    const toValue = total + current;
    if (!valid || !Number.isFinite(toValue) || toValue <= 0) continue;
    if (toValue < 10 && !noun) continue;

    const isTl = noun === 'tl' || noun === 'lira';
    const isDollar = noun === 'dolar';
    const isEuro = noun === 'euro';
    const prefix = isDollar ? '$' : isEuro ? '€' : '';
    const suffix = isTl ? ' TL' : '';
    const unitType = isTl || isDollar || isEuro ? 'currency' : noun || 'count';
    if (!found.some((f) => f.toValue === toValue)) {
      found.push({
        toValue,
        prefix,
        suffix,
        decimals: 0,
        unitType,
        metricKey: `${unitType}:${toValue}`,
        shortLabel: isTl ? `${toValue.toLocaleString('tr-TR')} TL` : formatShortNumber(toValue, prefix),
        badge: isTl || isDollar || isEuro ? 'TUTAR' : 'ÖLÇEK',
        raw: m[0].trim(),
        kind: isTl || isDollar || isEuro ? 'currency' : 'scaled',
      });
    }
  }

  // 3) Digit scaled numbers (TR + EN)
  const scaledRx =
    /(\d+(?:[.,]\d+)?)\s*(milyar|billion|milyon|million|bin|thousand|k|m|b)(?:\s*(tl|₺|lira|dolar|dollar|dollars|usd))?(?=$|[^a-zA-ZçğıöşüÇĞİÖŞÜ])/gi;
  while ((m = scaledRx.exec(s)) !== null) {
    const rawNumStr = m[1];
    const base = /\.\d{3}(?!\d)/.test(rawNumStr)
      ? Number(rawNumStr.replace(/\./g, ''))
      : Number(rawNumStr.replace(',', '.'));
    const unit = m[2].toLowerCase();
    const trailingCurr = (m[3] || '').toLowerCase();
    if (!Number.isFinite(base) || base <= 0) continue;
    let toValue;
    if (unit === 'milyar' || unit === 'billion' || unit === 'b') toValue = Math.round(base * 1_000_000_000);
    else if (unit === 'milyon' || unit === 'million' || unit === 'm') toValue = Math.round(base * 1_000_000);
    else toValue = Math.round(base * 1_000);
    const isTl = trailingCurr === 'tl' || trailingCurr === '₺' || trailingCurr === 'lira';
    const isDollar = !isTl && (trailingCurr === 'dolar' || trailingCurr.startsWith('dollar') || trailingCurr === 'usd' || /dollar|dolar|usd/i.test(s));
    const prefix = isDollar ? '$' : '';
    const suffix = isTl ? ' TL' : '';
    const unitType = isDollar || isTl ? 'currency' : 'count';
    if (!found.some((f) => f.toValue === toValue)) {
      found.push({
        toValue,
        prefix,
        suffix,
        decimals: 0,
        unitType,
        metricKey: `${unitType}:${toValue}`,
        shortLabel: isTl ? `${toValue.toLocaleString('tr-TR')} TL` : formatShortNumber(toValue, prefix),
        badge: inferMetricContextLabel(s, m.index, isTl || isDollar ? 'TUTAR' : 'TOTAL'),
        raw: m[0],
        kind: isTl || isDollar ? 'currency' : 'scaled',
      });
    }
  }

  // 4) Percentages
  const pctRx = /%\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*%/g;
  while ((m = pctRx.exec(s)) !== null) {
    const val = Number((m[1] || m[2]).replace(',', '.'));
    if (Number.isFinite(val) && val >= 0) {
      const isInt = Number.isInteger(val);
      found.push({
        toValue: isInt ? val : Number(val.toFixed(1)),
        prefix: '',
        suffix: '%',
        decimals: isInt ? 0 : 1,
        unitType: 'percent',
        metricKey: `percent:${val}`,
        shortLabel: `${val}%`,
        badge: inferMetricContextLabel(s, m.index, 'RATE'),
        raw: m[0],
        kind: 'percent',
      });
    }
  }

  // 5) Contextual numeric stats ("55 followers", "120 seconds", "38.500 TL", "500 kişi", "100.000 mesaj")
  const unitStatRx =
    /(?:^|[^\p{L}\p{N}])(\d{1,3}(?:[.,]\d{3})+|\d+)\s+(followers?|subscribers?|subs|users?|customers?|clients?|views?|likes?|downloads?|dollars?|dolar|euros?|lira|tl|projects?|tools?|ideas?|companies|brands|templates?|scenes?|seconds?|minutes?|hours?|days?|weeks?|months?|takipçi|abone|kullanıcı|müşteri|proje|araç|şablon|sahne|saniye|dakika|saat|gün|hafta|ay|yıl|kişi|kurban|mesaj|sms|site|link|hesap|kart)(?=$|[^\p{L}\p{N}])/giu;
  while ((m = unitStatRx.exec(s)) !== null) {
    const num = Number(m[1].replace(/[.,]/g, ''));
    const noun = m[2].toLocaleLowerCase('tr-TR');
    if (!Number.isFinite(num) || num < 0) continue;
    const isDollar = noun.startsWith('dollar') || noun === 'dolar';
    const isEuro = noun.startsWith('euro');
    const isTl = noun === 'tl' || noun === 'lira';
    const prefix = isDollar ? '$' : isEuro ? '€' : '';
    const suffix = isTl ? ' TL' : '';
    const badgeMap = {
      follower: 'FOLLOWERS', followers: 'FOLLOWERS',
      subscriber: 'SUBSCRIBERS', subscribers: 'SUBSCRIBERS', subs: 'SUBSCRIBERS',
      user: 'USERS', users: 'USERS',
      customer: 'CUSTOMERS', customers: 'CUSTOMERS',
      view: 'VIEWS', views: 'VIEWS',
      like: 'LIKES', likes: 'LIKES',
      project: 'PROJECTS', projects: 'PROJECTS',
      template: 'TEMPLATES', templates: 'TEMPLATES',
      scene: 'SCENES', scenes: 'SCENES',
      second: 'SECONDS', seconds: 'SECONDS',
      minute: 'MINUTES', minutes: 'MINUTES',
      hour: 'HOURS', hours: 'HOURS',
      day: 'DAYS', days: 'DAYS',
      takipçi: 'TAKİPÇİ', abone: 'ABONE', kullanıcı: 'KULLANICI', proje: 'PROJE',
      kişi: 'KİŞİ', kurban: 'MAĞDUR', mesaj: 'MESAJ', sms: 'SMS', site: 'SİTE',
      dakika: 'DAKİKA', saniye: 'SANİYE', saat: 'SAAT', gün: 'GÜN',
    };
    const badge = isDollar || isEuro || isTl
      ? inferMetricContextLabel(s, m.index, isTl ? 'TUTAR' : 'AMOUNT')
      : badgeMap[noun] || noun.toUpperCase();
    const unitType = isDollar || isEuro || isTl ? 'currency' : badgeMap[noun] || noun;
    if (!found.some((f) => f.toValue === num && f.unitType === unitType)) {
      found.push({
        toValue: Math.round(num),
        prefix,
        suffix,
        decimals: 0,
        unitType,
        metricKey: `${unitType}:${Math.round(num)}`,
        shortLabel: isTl ? `${Math.round(num).toLocaleString('tr-TR')} TL` : formatShortNumber(num, prefix),
        badge,
        raw: m[0].trim(),
        kind: isTl || isDollar || isEuro ? 'currency' : 'unit_stat',
      });
    }
  }

  // 6) Large plain numbers (>= 100, supporting BOTH Turkish dot-thousands "38.500", "99.500", "100.000" and EN comma-thousands, excluding years & ports)
  const plainMatches = s.match(/(?<![\d:])(\d{1,3}(?:[.,]\d{3})+|\d{3,})(?!\d)/g) || [];
  for (const raw of plainMatches) {
    const num = Number(raw.replace(/[.,]/g, ''));
    if (!Number.isFinite(num) || num < 100) continue;
    if (raw.length === 4 && !/[.,]/.test(raw) && num >= 1950 && num <= 2039) continue;
    if (found.some((f) => f.toValue === num)) continue;
    found.push({
      toValue: Math.round(num),
      prefix: '',
      suffix: '',
      decimals: 0,
      unitType: 'count',
      metricKey: `count:${Math.round(num)}`,
      shortLabel: formatShortNumber(num),
      badge: 'TOTAL',
      raw,
      kind: 'large',
    });
  }

  // 7) Multipliers
  const multMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:kat(?:ı|i|a|ına|ina)?|times|x)\b/i);
  if (multMatch && found.length === 0) {
    const v = Number(multMatch[1].replace(',', '.'));
    if (Number.isFinite(v) && v >= 2) {
      found.push({
        toValue: Math.round(v),
        prefix: '',
        suffix: 'x',
        decimals: 0,
        unitType: 'multiplier',
        metricKey: `multiplier:${Math.round(v)}`,
        shortLabel: `${v}x`,
        badge: 'SPEEDUP',
        raw: multMatch[0],
        kind: 'multiplier',
      });
    }
  }

  return found;
}

function extractDurationChallenge(sentence) {
  const s = String(sentence || '');
  const m = s.match(/\b(\d{1,3})\s*(days?|weeks?|months?|gün|hafta|ay)\b/i);
  if (!m) return null;
  const count = Number(m[1]);
  if (!Number.isFinite(count) || count < 3) return null;
  const rawUnit = m[2].toLowerCase();
  const unitLabel =
    rawUnit.startsWith('day') || rawUnit === 'gün'
      ? 'DAY'
      : rawUnit.startsWith('week') || rawUnit === 'hafta'
        ? 'WEEK'
        : 'MONTH';
  const pluralEn = unitLabel === 'DAY' ? 'DAYS' : unitLabel === 'WEEK' ? 'WEEKS' : 'MONTHS';
  return { count, unitLabel, pluralEn, raw: m[0] };
}

/**
 * V5.2 Safe availableLogos normalizer:
 * Accepts array of strings/objects, wrapper object `{ logos: [...] }` / map object, Promise, or null/undefined
 * and ALWAYS returns a clean string array (eliminates `(availableLogos || []).map is not a function`).
 */
export function normalizeAvailableLogos(input) {
  if (!input) return [];
  if (typeof input === 'string') {
    const s = input.trim();
    return s ? [s] : [];
  }
  if (Array.isArray(input)) {
    const out = [];
    for (const item of input) {
      if (typeof item === 'string' && item.trim()) {
        out.push(item.trim());
      } else if (item && typeof item === 'object') {
        const candidate = item.name || item.id || item.slug || item.key || item.fileName || '';
        if (typeof candidate === 'string' && candidate.trim()) out.push(candidate.trim());
      }
    }
    return out;
  }
  if (typeof input === 'object') {
    if (typeof input.then === 'function') return [];
    if (Array.isArray(input.logos)) return normalizeAvailableLogos(input.logos);
    if (Array.isArray(input.items)) return normalizeAvailableLogos(input.items);
    const vals = Object.values(input);
    const strVals = vals.filter((v) => typeof v === 'string' && v.trim());
    if (strVals.length > 0) return strVals.map((v) => v.trim());
    return Object.keys(input).filter((k) => Boolean(input[k])).map((k) => k.trim()).filter(Boolean);
  }
  return [];
}

function detectBrandsInSentence(sentence, availableLogos = []) {
  const s = String(sentence || '');
  const logoSet = new Set(normalizeAvailableLogos(availableLogos).map((l) => String(l).toLowerCase()));
  const found = [];
  for (const b of KNOWN_BRAND_CATALOG) {
    const rx = new RegExp(`(?:^|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ])${b.key}(?=$|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ']|'[a-zçğıöşü]+)`, 'i');
    const m = rx.exec(s);
    if (m) {
      found.push({ key: b.key, display: b.display, hasLogo: logoSet.has(b.key), pos: m.index });
    }
  }
  found.sort((a, b) => a.pos - b.pos);
  return found;
}

function extractYearsFromSentence(sentence) {
  return Array.from(
    new Set((String(sentence || '').match(/(?<!\d)(19[5-9]\d|20[0-3]\d)(?!\d)/g) || []).map((y) => Number(y)))
  ).sort((a, b) => a - b);
}

function countKeywordHits(textLower, words) {
  let hits = 0;
  for (const w of words) {
    if (textLower.includes(w)) hits++;
  }
  return hits;
}

const TR_BARE_FINAL_VERBS = new Set([
  'bitiyor', 'seçmekmiş', 'secmekmis', 'seçtim', 'sectim', 'aitmiş', 'aitmis',
  'demekmiş', 'demekmis', 'demekti', 'etmekmiş', 'olmakmış', 'vermekmiş', 'kalmakmış',
  'gitmekmiş', 'gelmekmiş', 'bilmekmiş', 'görmekmiş', 'sanırdım', 'sanıyordum',
  'kaldı', 'kaldi', 'oldu', 'oluyor', 'etti', 'ediyor', 'geçti', 'gecti',
  'yapıyor', 'yapiyor', 'veriyor', 'değil', 'degil', 'vardı', 'vardi', 'yoktu',
  'başladı', 'basladi', 'gitti', 'geldi', 'bitti', 'kaldık', 'kaldik', 'kaldım',
  'gördüm', 'bildim', 'anladım', 'öğrendim', 'kalmış', 'olmuş', 'etmiş', 'geçmiş',
  'vermiş', 'gitmiş', 'gelmiş', 'bakıyor', 'duruyor', 'çıkıyor', 'giriyor', 'dönüyor',
  'kalıyor', 'sürüyor', 'oturuyoruz', 'dönüyoruz', 'yürüyoruz', 'büyüyoruz', 'yaşıyoruz',
  'söylüyor', 'istiyor', 'bekliyor', 'yazıyor', 'okuyor', 'kalacağız', 'olacak',
  'döner', 'geçer', 'biter', 'kalır', 'olur', 'gider', 'gelir', 'büyür', 'başlar',
  'sürer', 'bakar', 'durur', 'çıkar', 'girer', 'verir', 'eder', 'yapar', 'bilir',
  'görür', 'bulur', 'tutar', 'yeter', 'yetti', 'aydınlattın', 'büyüdük',
]);

const TR_VERB_SUFFIX_RX = /(?:m[ae]km[ıiuü]ş|m[ıiuü]ş|y[oö]rum|y[oö]ruz|y[oö]r|d[ıiuü]m|t[ıiuü]m|d[ıiuü]k|t[ıiuü]k|d[ıiuü]|t[ıiuü]|c[ae]k|m[ae]l[ıi])$/i;
const TR_VERBAL_NOUN_TAIL_RX = /(?:m[ae]y[ıiuü]|m[ae]k)$/i;
const TR_EDGE_WEAK_WORDS = new Set([
  've', 'da', 'de', 'ki', 'bir', 'ile', 'için', 'bu', 'şu', 'o', 'ama', 'fakat', 'ancak',
  'veya', 'ya', 'hem', 'mi', 'mı', 'mu', 'mü', 'gibi', 'kadar', 'bile', 'yani', 'çünkü',
  'diye', 'ise', 'olarak', 'birine', 'değil',
]);
const TR_BARE_PRONOUNS = new Set(['seni', 'beni', 'onu', 'bizi', 'sizi', 'onları', 'bana', 'sana', 'ona']);

function stripOuterPunct(token) {
  return String(token || '').replace(/^[.,!?;:…"'“”‘’(\[]+|[.,!?;:…"'“”‘’)\]]+$/g, '');
}

function isTrBareConjugatedVerb(word) {
  const clean = stripOuterPunct(word).toLocaleLowerCase('tr-TR');
  if (!clean) return false;
  if (TR_BARE_FINAL_VERBS.has(clean)) return true;
  if (clean.length >= 4 && TR_VERB_SUFFIX_RX.test(clean)) return true;
  return false;
}

function isTrEdgeWeakWord(word) {
  const clean = stripOuterPunct(word).toLocaleLowerCase('tr-TR');
  return !clean || TR_EDGE_WEAK_WORDS.has(clean);
}

function findExactSentenceSlice(rawSentence, phrase) {
  const cleanPhrase = normalizeEditorialText(phrase).replace(/^[.,!?;:…"'“”‘’(\[]+|[.,!?;:…"'“”‘’)\]]+$/g, '').trim();
  if (!cleanPhrase) return '';
  const hay = normalizeEditorialText(rawSentence);
  const hayLow = hay.toLocaleLowerCase('tr-TR');
  const needleLow = cleanPhrase.toLocaleLowerCase('tr-TR');
  const idx = hayLow.indexOf(needleLow);
  if (idx >= 0) {
    return hay.slice(idx, idx + cleanPhrase.length).replace(/^[.,!?;:…"'“”‘’(\[]+|[.,!?;:…"'“”‘’)\]]+$/g, '').trim();
  }
  return '';
}

function pickCleanPhraseFromTokens(tokens, rawSentence, { maxWords = 3 } = {}) {
  const cleanTokens = tokens.map((t) => stripOuterPunct(t)).filter(Boolean);
  if (cleanTokens.length === 0) return '';

  // Remove trailing conjugated verbs
  let end = cleanTokens.length;
  while (end > 0 && isTrBareConjugatedVerb(cleanTokens[end - 1])) {
    end--;
  }
  if (end === 0) return '';

  // Prefer the noun/adverbial phrase immediately before a trailing verbal noun (e.g. "aynı masaya" before "yeniden oturmayı")
  // or before a trailing bare pronoun when >= 2 solid tokens precede it (e.g. "her gün yeniden" before "seni").
  let focusEnd = end;
  if (focusEnd >= 3 && TR_VERBAL_NOUN_TAIL_RX.test(cleanTokens[focusEnd - 1])) {
    let probe = focusEnd - 1;
    if (probe >= 2 && /^(yeniden|tekrar|hep|artık|yine)$/i.test(cleanTokens[probe - 1])) {
      probe--;
    }
    if (probe >= 2 && !isTrEdgeWeakWord(cleanTokens[probe - 1])) {
      focusEnd = probe;
    }
  } else if (focusEnd >= 3 && TR_BARE_PRONOUNS.has(cleanTokens[focusEnd - 1].toLocaleLowerCase('tr-TR'))) {
    const prevNonWeak = cleanTokens.slice(0, focusEnd - 1).filter((t) => !isTrEdgeWeakWord(t));
    if (prevNonWeak.length >= 2) {
      focusEnd = focusEnd - 1;
    }
  }

  let slice = cleanTokens.slice(Math.max(0, focusEnd - maxWords), focusEnd);
  while (slice.length > 0 && (isTrEdgeWeakWord(slice[0]) || isTrBareConjugatedVerb(slice[0]))) {
    slice.shift();
  }
  while (slice.length > 0 && (isTrEdgeWeakWord(slice[slice.length - 1]) || isTrBareConjugatedVerb(slice[slice.length - 1]))) {
    slice.pop();
  }
  if (slice.length === 0) return '';

  const joined = slice.join(' ');
  const exact = findExactSentenceSlice(rawSentence, joined);
  if (exact) return exact;

  // If punctuation split the slice inside rawSentence, fall back to the rightmost contiguous token pair/single inside rawSentence
  for (let len = Math.min(2, slice.length); len >= 1; len--) {
    const sub = slice.slice(slice.length - len).join(' ');
    const subExact = findExactSentenceSlice(rawSentence, sub);
    if (subExact && !isTrBareConjugatedVerb(subExact) && !isTrEdgeWeakWord(subExact)) {
      return subExact;
    }
  }
  return '';
}

/**
 * Prevents highlighting a single bare sentence-final Turkish conjugated verb / copula
 * (e.g. "bitiyor", "seçmekmiş", "demekmiş", "aitmiş", "seçtim", "kaldı", "oldu").
 * When lang === 'tr' and highlightWord is empty or rejected as a bare verb, runs a
 * 4-tier Turkish focus selector (quoted -> metric -> contrast/değil -> pre-predicate)
 * so 5+ word cards NEVER lose their highlight underline/highlighter.
 */
export function sanitizeHighlightWord(highlightWord, sentence = '', lang = 'en') {
  const rawSentence = normalizeEditorialText(sentence);
  const cleanSentenceNoQuotes = rawSentence.replace(/["“”'‘’]/g, '').trim();
  let candidate = normalizeEditorialText(highlightWord).replace(/^[.,!?;:…"'“”‘’(\[]+|[.,!?;:…"'“”‘’)\]]+$/g, '').trim();
  const isTr = lang === 'tr' || /[çğıöşüÇĞİÖŞÜ]/.test(rawSentence);
  if (!isTr) return candidate;

  const sWords = rawSentence.split(/\s+/).filter(Boolean);
  const lastSentenceWord = sWords.length > 0 ? sWords[sWords.length - 1] : '';
  const lastSentenceKey = stripOuterPunct(lastSentenceWord).toLocaleLowerCase('tr-TR');

  const cWords = candidate ? candidate.split(/\s+/).filter(Boolean) : [];
  const lastCandKey = cWords.length > 0 ? stripOuterPunct(cWords[cWords.length - 1]).toLocaleLowerCase('tr-TR') : '';

  const singleWordIsVerb =
    cWords.length === 1 &&
    (isTrBareConjugatedVerb(cWords[0]) ||
      isTrEdgeWeakWord(cWords[0]) ||
      (lastCandKey === lastSentenceKey && isTrBareConjugatedVerb(lastSentenceWord)));
  const multiWordEndsInFinalVerb =
    cWords.length >= 2 &&
    (isTrBareConjugatedVerb(cWords[cWords.length - 1]) ||
      (lastCandKey === lastSentenceKey && isTrBareConjugatedVerb(lastSentenceWord)));
  const exactCand = candidate ? findExactSentenceSlice(rawSentence, candidate) : '';
  const candTooLong =
    sWords.length >= 5 &&
    (cWords.length > 4 || (exactCand && exactCand.length > Math.max(12, Math.floor(rawSentence.length * 0.45))));

  if (candidate && exactCand && !singleWordIsVerb && !multiWordEndsInFinalVerb && !candTooLong) {
    return exactCand;
  }

  // --- 4-TIER TURKISH FOCUS SELECTOR (when candidate is empty or rejected) ---

  // Tier 1: Quoted focus ("...", “...”, '...', ‘...’) — 1 to 3 words inside quotes
  const quoteMatch = rawSentence.match(/["“'‘]([^"”'’]{2,48})["”'’]/);
  if (quoteMatch) {
    const inner = stripOuterPunct(normalizeEditorialText(quoteMatch[1]));
    const innerWords = inner.split(/\s+/).filter(Boolean);
    if (
      inner &&
      innerWords.length >= 1 &&
      innerWords.length <= 3 &&
      !(innerWords.length === 1 && (isTrBareConjugatedVerb(innerWords[0]) || isTrEdgeWeakWord(innerWords[0])))
    ) {
      const exactQ = findExactSentenceSlice(rawSentence, inner);
      if (exactQ) return exactQ;
    }
  }

  // Tier 2: Compound & metric phrases (e.g. "7/24", "%100", "3D Secure", "38.500 TL", "5.500 kez", "15 TL", "900 milyon")
  const compoundMetricMatch = rawSentence.match(
    /(?:3D\s*Secure|%\s*\d[\d.,]*|(?:[$€£₺]\s*)?\d[\d.,/]*(?:\s*(?:%|TL|₺|USD|EUR|milyon|milyar|bin|kez|defa|kere|gün|günde|yıl|yılda|ay|ayda|hafta|saat|dakika|saniye|kişi|fincan|ev|adım|katı?))?)/iu
  );
  if (compoundMetricMatch) {
    const mTxt = stripOuterPunct(normalizeEditorialText(compoundMetricMatch[0]));
    const exactM = findExactSentenceSlice(rawSentence, mTxt);
    if (exactM && !isTrBareConjugatedVerb(exactM)) return exactM;
  }
  const wordMetricMatch = rawSentence.match(
    /(?:^|[^\p{L}\p{N}])((?:iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|yüz|bin)\s+(?:yılda|yıl|günde|gün|ayda|ay|hafta|saat|kez|defa|kere|fincan|ev|kelime|cümle))(?=$|[^\p{L}\p{N}])/iu
  );
  if (wordMetricMatch) {
    const exactWM = findExactSentenceSlice(rawSentence, wordMetricMatch[1]);
    if (exactWM) return exactWM;
  }

  // Tier 3: Contrast / post-comma focus ("değil, ..." / "ama ...")
  const degilMatch = rawSentence.match(/(?:^|[^\p{L}\p{N}])değil\s*[,;:—–]\s*(.+)$/iu);
  if (degilMatch && degilMatch[1]) {
    const contrastTokens = degilMatch[1].split(/\s+/).filter(Boolean);
    const pickedContrast = pickCleanPhraseFromTokens(contrastTokens, rawSentence, { maxWords: 3 });
    if (pickedContrast) return pickedContrast;
  }
  const amaMatch = rawSentence.match(/(?:^|[^\p{L}\p{N}])ama\s+(.+)$/iu);
  if (amaMatch && amaMatch[1]) {
    const amaTokens = amaMatch[1].split(/\s+/).filter(Boolean);
    const pickedAma = pickCleanPhraseFromTokens(amaTokens, rawSentence, { maxWords: 3 });
    if (pickedAma) return pickedAma;
  }

  // Tier 4: Pre-predicate meaningful phrase (2-3 words before final verb, no leading/trailing weak connectors)
  if (sWords.length >= 2) {
    // Prefer the final clause if comma-separated and has enough content words
    const clauses = rawSentence
      .split(/[,;:—–]/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (clauses.length >= 2) {
      const lastClausePicked = pickCleanPhraseFromTokens(clauses[clauses.length - 1].split(/\s+/).filter(Boolean), rawSentence, {
        maxWords: 3,
      });
      if (lastClausePicked) return lastClausePicked;
    }

    const pickedFull = pickCleanPhraseFromTokens(sWords, rawSentence, { maxWords: 3 });
    if (pickedFull) return pickedFull;
  }

  // Hard non-empty guarantee for 5+ word Turkish sentences: pick the rightmost meaningful non-verb token(s)
  if (sWords.length >= 5) {
    const cleanedAll = cleanSentenceNoQuotes.split(/\s+/).map((w) => stripOuterPunct(w)).filter(Boolean);
    for (let i = cleanedAll.length - 1; i >= 0; i--) {
      if (!isTrBareConjugatedVerb(cleanedAll[i]) && !isTrEdgeWeakWord(cleanedAll[i])) {
        if (i > 0 && !isTrBareConjugatedVerb(cleanedAll[i - 1]) && !isTrEdgeWeakWord(cleanedAll[i - 1])) {
          const pairExact = findExactSentenceSlice(rawSentence, `${cleanedAll[i - 1]} ${cleanedAll[i]}`);
          if (pairExact) return pairExact;
        }
        const singleExact = findExactSentenceSlice(rawSentence, cleanedAll[i]);
        if (singleExact) return singleExact;
      }
    }
  }

  return '';
}

function pickHighlightPhrase(sentence, lang = 'en') {
  const raw = normalizeEditorialText(sentence);
  const isTr = lang === 'tr' || /[çğıöşüÇĞİÖŞÜ]/.test(raw);
  if (isTr) {
    // Let the 4-tier Turkish focus selector pick the cleanest quote/metric/contrast/pre-predicate phrase directly
    return sanitizeHighlightWord('', raw, 'tr');
  }
  const clean = raw.replace(/["""'']/g, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 3) {
    return sanitizeHighlightWord(clean.replace(/[.,!?;:…]+$/g, ''), raw, lang);
  }
  const numIdx = words.findIndex((w) => /\d|[$€£%₺]/.test(w));
  if (numIdx >= 0) {
    const start = Math.max(0, numIdx - 1);
    const numSpan = words.slice(start, Math.min(words.length, start + 3)).join(' ').replace(/[.,!?;:…]+$/g, '');
    return sanitizeHighlightWord(numSpan, raw, lang);
  }
  const tail = words.slice(-3);
  while (tail.length > 1 && STOPWORDS.has(tail[0].toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]/g, ''))) {
    tail.shift();
  }
  return sanitizeHighlightWord(tail.join(' ').replace(/[.,!?;:…]+$/g, ''), raw, lang);
}

// ============================================================================
// 12 PARAMETRIC CUSTOM SCENES — SEMANTIC MATCHER & PROP EXTRACTOR (V3.6.1)
// Concrete physical objects (concreteRx) strongly outrank abstract mood words!
// ============================================================================

const CUSTOM_SCENE_RULES = [
  // Story & Paper-Cutout (7)
  {
    id: 'cutout_two_cups_table',
    category: 'story',
    concreteRx: /(?:^|[^\p{L}\p{N}])(masa|masaya|masada|masanın|masayı|sofra|sofrada|sofraya|çay|çayı|kahve|kahveyi|fincan|table|coffee|tea|cup|cups|mug)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(otur|oturmayı|oturup|oturuyoruz|karşılıklı|breakfast|sit together|across from)(?=$|[^\p{L}\p{N}])/iu,
    weight: 90,
    concreteWeight: 118,
    sketch: 'cups_steam',
  },
  {
    id: 'cutout_calendar_wind',
    category: 'story',
    concreteRx: /(?:^|[^\p{L}\p{N}])(\d[\d.,]*\s*(?:gün|günde|yıl|yılda|ay|ayda|hafta|kez|days?|years?|months?)|takvim|takvimler|calendar)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(zaman|vakit|geçiyor|bitiyor|göz kırp|yaşlan|passing|blink|decades|years ago)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 117,
    sketch: 'hourglass',
  },
  {
    id: 'cutout_home_window',
    category: 'story',
    concreteRx: /(?:^|[^\p{L}\p{N}])(ev|eve|evim|evde|evin|evimiz|yuva|yuvamız|pencere|penceresi|home|house|window|roof)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(gece|dönmek|dönüyoruz|kapı|ışık|sıcak|night|return|warm light|come home)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 116,
    sketch: 'house_warm',
  },
  {
    id: 'cutout_shared_umbrella',
    category: 'story',
    concreteRx: /(?:^|[^\p{L}\p{N}])(şemsiye|şemsiyeyi|yağmur|yağmurda|fırtına|fırtınada|umbrella|rain|storm)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(zor gün|zorluk|kırılınca|yorulunca|omuz|sığın|ağır|karanlık|shelter|rough|tough|tired|broken|hard days)(?=$|[^\p{L}\p{N}])/iu,
    weight: 86,
    concreteWeight: 116,
    sketch: 'umbrella_rain',
  },
  {
    id: 'cutout_lantern_roots',
    category: 'story',
    concreteRx: /(?:^|[^\p{L}\p{N}])(fener|fenerle|feneri|kök|kökler|kök sal|lantern|root|roots)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(yol|yollar|yollardan|yürümek|umut|ait|aitmiş|nefes|büyümek|gelecek|başlangıç|path|belong|breathe|journey|future|grow|light the way)(?=$|[^\p{L}\p{N}])/iu,
    weight: 87,
    concreteWeight: 115,
    sketch: 'roots_sprout',
  },
  {
    id: 'cutout_distance_bridge',
    category: 'story',
    concreteRx: /(?:^|[^\p{L}\p{N}])(köprü|mesafe|mesafeler|kilometre|şehir|şehirler|ekran|telefon|bridge|distance|miles|cities|screen|phone)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(uzak|mesaj|özlem|bekle|sesini|apart|call|text|miss you|far away)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 115,
    sketch: 'bridge_thread',
  },
  {
    id: 'cutout_heart_orbit',
    category: 'story',
    concreteRx: /(?:^|[^\p{L}\p{N}])(yörünge|yörüngede|kalp|kalbin|kalbinin|kalbim|orbit|heart)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(sevgi|sevmek|aşk|seçmek|seçmekmiş|seçtim|seninle|birlikte|sonsuz|love|choose|chosen|together|soul|forever)(?=$|[^\p{L}\p{N}])/iu,
    weight: 85,
    concreteWeight: 114,
    sketch: 'orbit',
  },
  // Documentary & Metaphor (5)
  {
    id: 'sms_phishing_hook',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(sms|kargo|oltalama|dolandırıcı|dolandırıcılık|sahte link|phishing|scam|fraud|fake link|bait)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(tıkla|text message|hook|click the link)(?=$|[^\p{L}\p{N}])/iu,
    weight: 92,
    concreteWeight: 118,
    sketch: 'magnifier',
  },
  {
    id: 'leaking_pipe_money',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(maaş|brüt.*net|net\s+gelir|vergi\s+kesinti|bütçe\s+sızıntı|fatura\s+sızıntı|gelir.*gider|salary|gross.*net|tax\s+drain|budget\s+leak)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(maaş|brüt|vergi\s+kesinti|bütçe|fatura|abonelik\s+gideri|salary|tax\s+deduction|budget\s+drain)(?=$|[^\p{L}\p{N}])/iu,
    weight: 86,
    concreteWeight: 114,
    sketch: 'coins_flow',
  },
  {
    id: 'iceberg_hidden_layers',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(buzdağı|buzdağının|suyun altında|iceberg|waterline|below the surface|tip of)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(yüzey|altında|gizli|perde arkası|görünmeyen|aslında|gerçek maliyet|surface|beneath|underneath|hidden|unseen)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 116,
    sketch: 'ripple',
  },
  {
    id: 'magnifying_glass_scan',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(büyüteç|büyüteçle|madde|maddeleri|sözleşme|küçük yazı|fine print|clause|audit|forensic)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(incele|incelediğimizde|kanıt|belge|ayrıntı|denetim|araştır|investigate|inspect|evidence|scan|examine|proof)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 115,
    sketch: 'magnifier',
  },
  {
    id: 'domino_chain_trigger',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(domino|zincirleme|tedarik zinciri|dominoes|chain reaction|cascade|snowball)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(tetikle|çöküş|kriz|etki|peş peşe|devrildi|trigger|collapse|ripple effect|crash)(?=$|[^\p{L}\p{N}])/iu,
    weight: 90,
    concreteWeight: 116,
    sketch: 'journey',
  },
  // V3.7 Documentary & Systems Pack (+18)
  {
    id: 'numbered_step_card',
    category: 'documentary',
    concreteRx: /^(?:bir|iki|üç|dört|beş|1|2|3|4|5)\s*[:.)—–-]+\s*|(?:^|[^\p{L}\p{N}])(birincisi|ikincisi|üçüncüsü|ilk adım|ikinci adım|üçüncü adım|step\s*[1-5])(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(birincisi|ikincisi|üçüncüsü|step\s*[1-5])(?=$|[^\p{L}\p{N}])/iu,
    weight: 80,
    concreteWeight: 120,
    sketch: 'journey',
  },
  {
    id: 'progressive_checklist',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(üç refleks|üç kural|kontrol listesi|checklist|şu kuralları|sırasıyla kontrol|üç adım)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(önlem|doğrula|kontrol et|dikkat et|listesi)(?=$|[^\p{L}\p{N}])/iu,
    weight: 86,
    concreteWeight: 118,
    sketch: 'magnifier',
  },
  {
    id: 'split_screen_compare',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(bir yanda|diğer yanda|ekranında|onun ekranında|senin ekranında|aynı anda|side by side|while you see)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(kıyas|karşılaştır|iki ekran|iki yüz|farkı|vs)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 120,
    sketch: 'bridge_thread',
  },
  {
    id: 'myth_vs_reality',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(sanırsın|sanıyoruz|sandığımız|efsane|zannedilir|yanılgı|aslında ise|gerçekte ise|myth|people think|in reality)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(yanlış biliyoruz|aksine|göründüğü gibi değil|gerçek bambaşka)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 120,
    sketch: 'magnifier',
  },
  {
    id: 'funnel_drop',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(99\.500|99500|100\.000|yüz bin|huni|funnel|eleme|eleniyor|büyük çoğunluğu sil|sadece.*kişi|yalnızca.*kişi|dönüşüm oranı)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(binlerce kişi|yüzde bir|azınlık|düşüyor|kalıyor|tıklıyor)(?=$|[^\p{L}\p{N}])/iu,
    weight: 90,
    concreteWeight: 122,
    sketch: 'coins_flow',
  },
  {
    id: 'threshold_scale',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(15\s*tl|küçük tutar|küçük ücret|küçük rakam|sembolik|eşik|mikro|büyük tutar|38\.500|terazi|threshold|tiny fee|massive loss)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(önemsiz görün|ucuz|küçük bir|devasa|büyük kayıp|katı)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 121,
    sketch: 'coins_flow',
  },
  {
    id: 'saas_pricing_card',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(phishing kit|hazır paket|abonelik|saas|aylık|panel kirala|telegram.*sat|satılık kit|dolandırıcılık paketi|subscription|pricing|kit for \$)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(paket|lisans|kirala|dolar|satın al|fiyatlandırma|hizmet olarak)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 122,
    sketch: 'coins_flow',
  },
  {
    id: 'countdown_respawn',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(geri sayım|dakika içinde|saniye içinde|kapatılsa bile|yenisi açılıyor|yeni domain|respawn|countdown|kapanır kapanmaz|birkaç dakika)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(acele|süre dolmadan|hemen|anında|sürekli yenilen|saat|sayaç)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 120,
    sketch: 'hourglass',
  },
  {
    id: 'escalation_curve',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(tırman|katlan|hızla art|patlama|grafik|eğri|yükseliş|escalation|spike|exponential|büyüyen zarar|büyüyor)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(artış|zirve|fırladı|katladı|giderek|daha fazla)(?=$|[^\p{L}\p{N}])/iu,
    weight: 86,
    concreteWeight: 116,
    sketch: 'journey',
  },
  {
    id: 'sms_thread_spoof',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(aynı sohbet|aynı zincir|eski mesajların altına|gerçek banka.*altına|sender id|spoof|sms başlığı|başlık taklit|aynı başlık|mesaj zinciri)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(sms geldi|kargo mesajı|banka mesajı|bildirim geldi|mesaj kutusu)(?=$|[^\p{L}\p{N}])/iu,
    weight: 91,
    concreteWeight: 124,
    sketch: 'magnifier',
  },
  {
    id: 'fake_loading_spinner',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(yükleniyor|dönen çember|bekletiyor|işleminiz yapılıyor|sahte bekleme|loading|spinner|ekran dönüyor|o sırada arkada)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(beklerken|bekleme ekranı|zaman kazan|oyala|dönüyor)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 122,
    sketch: 'hourglass',
  },
  {
    id: 'card_cvv_anatomy',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(cvv|kart numarası|son kullanma|kredi kartı bilgi|kartın arka|16 haneli|card number|expiry|kart bilgileri)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(kartını gir|ödeme formu|kart bilgisi|banka kartı|kredi kartı)(?=$|[^\p{L}\p{N}])/iu,
    weight: 90,
    concreteWeight: 123,
    sketch: 'magnifier',
  },
  {
    id: 'otp_trap_highlight',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(3d secure|3d-secure|6 haneli|altı haneli|onay kodu|doğrulama kodu|otp|tek kullanımlık şifre|şifreyi girdiğin|kod geldi)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(sms kodu|bankadan gelen kod|tutar farklı|onayladığın|şifre)(?=$|[^\p{L}\p{N}])/iu,
    weight: 92,
    concreteWeight: 125,
    sketch: 'magnifier',
  },
  {
    id: 'live_keystroke_stream',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(sen yazarken|tuşa bastığın anda|tuş vuruşu|anlık düşüyor|canlı panel|canlı düşüyor|keystroke|keylogger|gerçek zamanlı|submit.*basmadan|gönder demeden)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(canlı akış|anlık gör|ekranına düş|harf harf|yazdığın her)(?=$|[^\p{L}\p{N}])/iu,
    weight: 91,
    concreteWeight: 125,
    sketch: 'bridge_thread',
  },
  {
    id: 'database_leak_grid',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(veri sızıntısı|veritabanı|sızdırılan|data leak|breach|numara listesi|havuz|listeleri|satılan veri|telefon numaraları)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(kayıt|liste|veri tabanı|kişisel veri|sızdı|toplanan)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 121,
    sketch: 'magnifier',
  },
  {
    id: 'network_broadcast_blast',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(toplu gönderim|toplu sms|yüz binlerce.*aynı anda|aynı anda.*gönder|broadcast|bot ağı|rastgele.*numara|otomatik gönder)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(yayın|dağıtım|binlerce mesaj|aynı mesajı|ağ üzerinden|tek tıkla)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 120,
    sketch: 'ripple',
  },
  {
    id: 'browser_address_bar',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(adres çubuğu|alan adı|domain|url|uzantı|sahte site|benzer harf|typosquat|https|kilit simgesi|linke bak|web adresi)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(tarayıcı|site adresi|linki|sayfa adresi|taklit site)(?=$|[^\p{L}\p{N}])/iu,
    weight: 91,
    concreteWeight: 123,
    sketch: 'magnifier',
  },
  {
    id: 'shield_lock_rules',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(korunma|kendini koru|altın kural|savunma|güvenlik kalkanı|kalkan|asla tıklama|resmi uygulama|bankayı kendin ara|protection|golden rules)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(güvenli|korunmak|dikkat|önlem al|şüpheli)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 119,
    sketch: 'magnifier',
  },
  // V3.8 Pack B Evergreen Documentary, Economy & Systems (+21)
  {
    id: 'revenue_split_chain',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(yazılımı yazan|riski almıyor|aylık kira|kâr payı|kar payı|gelir paylaş|komisyon payı|platform.*operatör)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(kira|komisyon|paylaşım|yazılımcı|saha)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 124,
    sketch: 'coins_flow',
  },
  {
    id: 'donut_breakdown',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(dağılım|dilim|yüzde.*yüzde|payı|pasta grafiği|büyük çoğunluğu|azınlığı)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(oranı|kesim|bölüm|pay)(?=$|[^\p{L}\p{N}])/iu,
    weight: 84,
    concreteWeight: 112,
    sketch: 'coins_flow',
  },
  {
    id: 'multi_bar_rank',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(en yüksek|en büyük pay|sıralama|ilk sırada|zirvede|en çok)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(kıyasla|lider|üst sırada|karşılaştır)(?=$|[^\p{L}\p{N}])/iu,
    weight: 84,
    concreteWeight: 112,
    sketch: 'coins_flow',
  },
  {
    id: 'hidden_cost_stack',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(gizli maliyet|ek kesinti|üstüne binen|görünmeyen bedel|gerçek fatura|borç yükü)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(maliyet|fatura|bedel|katlanarak)(?=$|[^\p{L}\p{N}])/iu,
    weight: 85,
    concreteWeight: 114,
    sketch: 'coins_flow',
  },
  {
    id: 'subscription_cycle',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(tekrarlayan|abonelik döngüsü|her ay|otomatik yenilen|sürekli gelir|döngü)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(abonelik|yenileme|periyodik|aylık)(?=$|[^\p{L}\p{N}])/iu,
    weight: 85,
    concreteWeight: 114,
    sketch: 'orbit',
  },
  {
    id: 'balance_ledger',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(terazi|iki kefe|ağır bas|risk dengesi|küçük yem.*büyük|kazanç.*risk)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(denge|kefe|ağır|tartı)(?=$|[^\p{L}\p{N}])/iu,
    weight: 84,
    concreteWeight: 114,
    sketch: 'coins_flow',
  },
  {
    id: 'horizontal_timeline',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(eskiden.*amatör|artık öyle çalışmıyor|eskiden.*bugün|zaman içinde.*dönüştü|eski yöntem|evrim)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(eskiden|geçmişte|bugün ise|dönüştü|evrildi)(?=$|[^\p{L}\p{N}])/iu,
    weight: 87,
    concreteWeight: 122,
    sketch: 'journey',
  },
  {
    id: 'cross_border_route',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(yurt dışındaki|yurt dışı.*geçit|sms geçit|sınır ötesi|yabancı sunucu|denetimsiz geçit)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(yurt dışı|rota|geçit|operatör ağı|sınır)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 125,
    sketch: 'bridge_thread',
  },
  {
    id: 'decision_branch',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(iki yol|iki seçenek|karar anı|tıklarsan|tıklamazsan|durup bakarsan)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(seçim|karar|yol ayrımı|tercih)(?=$|[^\p{L}\p{N}])/iu,
    weight: 84,
    concreteWeight: 112,
    sketch: 'journey',
  },
  {
    id: 'middleman_proxy',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(ortadaki adam|aracı|proxy|canlı kumanda paneli|operatörün ekranına|seninle banka arasında)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(kumanda paneli|sahte arayüz|aktarım|araya gir)(?=$|[^\p{L}\p{N}])/iu,
    weight: 90,
    concreteWeight: 124,
    sketch: 'bridge_thread',
  },
  {
    id: 'cloud_pipeline',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(otomasyon|boru hattı|otomatik işleme|pipeline|bot akışı|makine gibi)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(otomatik|sistem|işleme|dağıtım)(?=$|[^\p{L}\p{N}])/iu,
    weight: 85,
    concreteWeight: 114,
    sketch: 'journey',
  },
  {
    id: 'logistics_volume',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(milyonlarca.*paket|milyonlarca.*kargo|dağıtımda|günlük kargo|kargo hacmi)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(paket|kargo.*yoğun|teslimat.*milyon)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 124,
    sketch: 'ripple',
  },
  {
    id: 'cognitive_fatigue_meter',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(yorgun|tehlike alarmını kapat|dikkat dağınıklığı|zihinsel yorgun|dalgınlık|alarm sistemi.*kapat)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(yorgunluk|dalgın|dikkat|beyin|zihin)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 125,
    sketch: 'ripple',
  },
  {
    id: 'urgency_countdown',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(aciliyet|süre doluyor|iade edilecek|son 24 saat|hemen işlem|zaman baskısı)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(acele|panik|hemen|süre|vakit)(?=$|[^\p{L}\p{N}])/iu,
    weight: 86,
    concreteWeight: 116,
    sketch: 'hourglass',
  },
  {
    id: 'key_handover',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(kendi elinle.*anahtar|anahtarı.*ver|kapısını açıp|kasayı açıp|kendi ellerinle)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(anahtar|kilit.*aç|teslim et)(?=$|[^\p{L}\p{N}])/iu,
    weight: 90,
    concreteWeight: 126,
    sketch: 'magnifier',
  },
  {
    id: 'notification_flood',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(bildirim yağmuru|gün boyu.*bildirim|onlarca bildirim|mesaj gürültüsü)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(bildirim|ekranına düşen|gürültü)(?=$|[^\p{L}\p{N}])/iu,
    weight: 84,
    concreteWeight: 114,
    sketch: 'ripple',
  },
  {
    id: 'trust_badge_illusion',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(kilit simgesi|kilit ikonu|resmi logo|tanıdık arayüz|güvenli san|güven sinyali)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(taklit|logo|kilit|güven|resmi görün)(?=$|[^\p{L}\p{N}])/iu,
    weight: 86,
    concreteWeight: 118,
    sketch: 'magnifier',
  },
  {
    id: 'redacted_dossier',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(dosya|deşifre|gizli kayıt|sansür|arka plan.*kayıt)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(bulgu|rapor|kayıt|gizli)(?=$|[^\p{L}\p{N}])/iu,
    weight: 82,
    concreteWeight: 110,
    sketch: 'magnifier',
  },
  {
    id: 'contract_clause_zoom',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(küçük puntolu|küçük yazı|tek satır|gözden kaçan satır|tutarı okumadan)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(satır|detay|okumadan|gözden kaç)(?=$|[^\p{L}\p{N}])/iu,
    weight: 83,
    concreteWeight: 112,
    sketch: 'magnifier',
  },
  {
    id: 'verdict_stamp_card',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(sonuç olarak|özetle|kanıtlandı|asıl gerçek şu|temel bulgu)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(gerçek|bulgu|sonuç|karar)(?=$|[^\p{L}\p{N}])/iu,
    weight: 80,
    concreteWeight: 108,
    sketch: 'magnifier',
  },
  {
    id: 'pros_cons_matrix',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(görünen.*gerçek|risk.*önlem|artı.*eksi|iki yüzü)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(karşılaştırma|tablo|fark|iki taraf)(?=$|[^\p{L}\p{N}])/iu,
    weight: 82,
    concreteWeight: 110,
    sketch: 'bridge_thread',
  },
  // V4.2 Pack C — Chronology & Financial Crime / Systems (+5 scenes)
  {
    id: 'timeline_chapter_stamp',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(dakika\s+(?:sıfır|bir|iki|üç|dört|beş|\d+)|(?:bir|iki|üç|dört|beş|\d+)\s+(?:dakika|saat|ay|yıl)\s+sonra|ve\s+şimdi\s+bugüne|şimdi\s+bugüne|minute\s+(?:zero|one|two|three|four|five|\d+)|\d+\s+(?:months?|years?|hours?)\s+later)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(dakika\s+(?:sıfır|bir|iki|üç|dört|beş)|ay\s+sonra|saat\s+sonra|yıl\s+sonra)(?=$|[^\p{L}\p{N}])/iu,
    weight: 92,
    concreteWeight: 136,
    sketch: 'hourglass',
  },
  {
    id: 'telegram_job_scam',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(telegram|kripto\s+arbitrajı|hesap\s+ortakları|günlük\s+[\d.]+\s*(?:[-–]\s*[\d.]+\s*)?(?:tl|lira)|komisyon.*ilan|ilan.*komisyon)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(telegram|ilan|komisyon|arbitraj|dm'den|ek\s+gelir)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 132,
    sketch: 'magnifier',
  },
  {
    id: 'money_layering_web',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(katmanlama|parçalara\s+bölünüyor|ön\s+ödemeli\s+cüzdan|örümcek\s+ağı|usdt|trc20|soğuk\s+cüzdan|p2p)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(parçala|katman|cüzdan|kripto|aklama|kiralık\s+iban)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 134,
    sketch: 'orbit',
  },
  {
    id: 'case_file_explosion',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(ağır\s+ceza|ayrı\s+ayrı\s+dosya|ayrı\s+dava|tck\s*158|4\s+yıldan\s+10\s+yıla|on\s+iki\s+ayrı|12\s+ayrı|sabıka|hapis\s+cezası)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(ağır\s+ceza|dava\s+dosya|tck|sabıka|hapis|cezaevi|savcılık)(?=$|[^\p{L}\p{N}])/iu,
    weight: 90,
    concreteWeight: 135,
    sketch: 'magnifier',
  },
  {
    id: 'triangle_scam_diagram',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(üçgen\s+dolandırıcılık|yanlışlıkla.*(?:para|iban|geldi)|başka\s+iban'?a\s*(?:at|gönder)|bankanı\s+arayıp\s+iade|gönderene\s+iade)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(üçgen|yanlışlıkla.*hesabına|iade\s+et|başka\s+iban)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 135,
    sketch: 'bridge_thread',
  },
  // V4.4 Pack D — Universal Documentary Infographics (+8 topic-agnostic scenes)
  {
    id: 'cause_effect_chain',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(bu\s+yüzden|bunun\s+sonucunda|çünkü|dolayısıyla|mekanizma|nasıl\s+çalışıyor|zincir|önce.*sonra|ardından)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(sebep|neden|sonuç|etki|süreç|aşamada|yol\s+aç)(?=$|[^\p{L}\p{N}])/iu,
    weight: 87,
    concreteWeight: 118,
    sketch: 'journey',
  },
  {
    id: 'myth_vs_fact_split',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(sanılanın\s+aksine|herkes\s+sanır|aslında\s+öyle\s+değil|yalan|gerçekte\s+ise|oysa\s+gerçek|sandığın\s+gibi\s+değil|masum\s+görün.*ama)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(ama\s+aslında|oysa|aksine|gerçekte|yanılsama|zannedilir)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 120,
    sketch: 'magnifier',
  },
  {
    id: 'consequence_cascade',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(bloke|kara\s+liste|masak|vergi\s+inceleme|icra|haciz|hesapların\s+kapan|zincirleme\s+etki|tek\s+hatada|peş\s+peşe\s+gel)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(yaptırım|ceza|kayıp|sonuçlar|bedel|zarar|riskler)(?=$|[^\p{L}\p{N}])/iu,
    weight: 89,
    concreteWeight: 122,
    sketch: 'ripple',
  },
  {
    id: 'spotlight_dossier_profile',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(ıslak\s+imza|tc\s+kimlik|dekont|kamera\s+kaydı|ip\s+adresi|savcı|delil|kanıt|iz\s+bırak|kayıt\s+altında|kimlik\s+bilgi)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(kayıt|iz|belge|profil|sorumluluk|adına\s+kayıtlı)(?=$|[^\p{L}\p{N}])/iu,
    weight: 88,
    concreteWeight: 121,
    sketch: 'magnifier',
  },
  {
    id: 'funnel_breakdown',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(eleniyor|süzül|daral|çoğu\s+fark|sadece\s+küçük|azınlık|adım\s+adım\s+azal|eleme\s+süreci)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(oran|kademe|filtre|eleme|daralma)(?=$|[^\p{L}\p{N}])/iu,
    weight: 85,
    concreteWeight: 115,
    sketch: 'coins_flow',
  },
  {
    id: 'risk_multiplier_bars',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(katlanarak|kat\s+kat\s+art|giderek\s+büyüyen|her\s+seferinde|çarpı|misli|yıldan\s+yıla|ceza\s+art)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(artış|büyüme|yüksel|çoğal|katla|maliyet)(?=$|[^\p{L}\p{N}])/iu,
    weight: 86,
    concreteWeight: 117,
    sketch: 'coins_flow',
  },
  {
    id: 'decision_fork',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(ne\s+yapmalısın|yapman\s+gereken|asla\s+yapma|yerine\s+şunu|yanlış\s+hamle|doğru\s+refleks|iki\s+seçenek|ya\s+.*\s+ya\s+da)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(önlem|refleks|hamle|tercih|karar|korunma)(?=$|[^\p{L}\p{N}])/iu,
    weight: 87,
    concreteWeight: 119,
    sketch: 'journey',
  },
  {
    id: 'entity_network_radar',
    category: 'documentary',
    concreteRx: /(?:^|[^\p{L}\p{N}])(şebeke|ağ\s+yapısı|bağlantılı\s+hesap|paravan\s+şirket|aracılar|aktörler|kurumlar|banka.*savcılık|ekosistem)(?=$|[^\p{L}\p{N}])/iu,
    rx: /(?:^|[^\p{L}\p{N}])(ağ|bağlantı|aktör|kurum|sistem|hesaplar)(?=$|[^\p{L}\p{N}])/iu,
    weight: 87,
    concreteWeight: 119,
    sketch: 'orbit',
  },
];

const DOC_FORBIDDEN_MICRO_SKETCHES = new Set(['cups_steam', 'umbrella_rain', 'house_warm', 'roots_sprout', 'bridge_thread']);

export function pickMicroSketchForSentence(text, { tone = 'documentary', fallbackIndex = 0 } = {}) {
  const s = normalizeEditorialText(text);
  const isStory = tone === 'story';
  // V3.9 Strict Genre Lock for micro_sketch: documentary/investigative NEVER picks coffee cups, umbrella, house or story sketches!
  for (const rule of CUSTOM_SCENE_RULES) {
    if (!isStory && (rule.category === 'story' || DOC_FORBIDDEN_MICRO_SKETCHES.has(rule.sketch))) continue;
    if (rule.concreteRx?.test(s) && ALLOWED_MICRO_SKETCHES.has(rule.sketch)) {
      return rule.sketch;
    }
  }
  for (const rule of CUSTOM_SCENE_RULES) {
    if (!isStory && (rule.category === 'story' || DOC_FORBIDDEN_MICRO_SKETCHES.has(rule.sketch))) continue;
    if (rule.rx.test(s) && ALLOWED_MICRO_SKETCHES.has(rule.sketch)) {
      return rule.sketch;
    }
  }
  const storyPool = ['cups_steam', 'house_warm', 'roots_sprout', 'umbrella_rain', 'bridge_thread', 'hourglass', 'journey', 'ripple', 'orbit', 'time'];
  const docPool = ['magnifier', 'hourglass', 'journey', 'ripple', 'orbit'];
  const pool = isStory ? storyPool : docPool;
  return pool[Math.abs(fallbackIndex) % pool.length];
}

const FRAGMENT_LEADING_CONNECTORS_RX =
  /^(?:veya|ve|ama|fakat|ancak|çünkü|ki|de|da|ya da|ile|hatta|oysa|üstelik|yani|and|or|but|so|because|while|which|that)\s+/iu;

const DANGLING_QUANTIFIER_MODIFIERS = new Set([
  'milyonlarca', 'binlerce', 'yüzlerce', 'onlarca', 'küçücük', 'sıradan', 'sahte',
  'gerçek', 'küçük', 'büyük', 'yüksek', 'düşük', 'gizli', 'anlık', 'otomatik', 'dijital',
  'arkasında', 'arkasındaki', 'ardında', 'ardındaki', 'milyarlarca',
  'tam', 'olarak', 'nasıl', 'nereye', 'neden', 'üzere', 'kendi', 'bütün', 'verilerinin',
  'karşıdaki', 'teknik', 'sadece', 'yalnızca', 'numaranı', 'dolandırıcıya', 'kuyumcu',
  'kredi', 'yurt', 'dışı', 'haneli',
]);

const FRAGMENT_TRAILING_INCOMPLETE = new Set([
  've', 'veya', 'ya', 'ama', 'fakat', 'ancak', 'ile', 'için', 'gibi', 'kadar', 'de', 'da', 'ki',
  'bir', 'bu', 'şu', 'o', 'daha', 'en', 'çok', 'her', 'hiç', 'içinde', 'üzerinde', 'üstünde', 'altında',
  'yeni', 'acemi', 'olduğu', 'linkin', 'kartı', 'kartın', 'mesajın', 'sitenin', 'bankanın',
  'referans', '7/24', 'kargo', 'hatalı',
  'üretilen', 'olmuş', 'olan', 'edilen', 'yapılan', 'gelen', 'giden', 'kalan', 'verilen', 'alan',
  'gönderilen', 'bekleyen', 'çalışan', 'görünen', 'bin', 'milyon', 'milyar', 'canlı', 'rastgele',
  'sadece', 'yalnızca', 'bile', 'ise', 'diye', 'göre', 'karşı', 'sonra', 'önce', 'doğru',
  ...DANGLING_QUANTIFIER_MODIFIERS,
  'the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by',
]);

/**
 * V3.8 Bug 5: Strips stray unmatched double quotes (") so cards NEVER display a dangling open quote.
 */
export function balanceOrStripQuotes(text = '') {
  let s = String(text || '');
  const straightCount = (s.match(/"/g) || []).length;
  if (straightCount % 2 === 1) {
    s = s.replace(/"/g, '');
  }
  const openCurly = (s.match(/“/g) || []).length;
  const closeCurly = (s.match(/”/g) || []).length;
  if (openCurly !== closeCurly) {
    s = s.replace(/[“”]/g, '');
  }
  return s.replace(/\s+/g, ' ').trim();
}

const CRITICAL_ENDING_PREDICATE_RX =
  /(?:ihtiyacın\s+yok|gerek\s+yok|gerekmez|yapmaz|değil|döndürüyor|gönder|yutmuyor|oluyor|etmez|olmaz|yok|çalışmaz|korumaz|kanıtlamaz|vermez|kalmaz|bilmiyor|almıyor|durmuyor|bitmiyor)[.!?…]*$/iu;

/**
 * V3.9 Bug 5 Fix: Cleans mid-sentence split fragments and stray quotes into complete 4-9 word editorial phrases
 * while STRICTLY preserving trailing verbs & negations ("teknik bilgiye ihtiyacın yok" NEVER loses "ihtiyacın yok"!).
 */
const TR_PROTECTED_IDIOM_PAIRS_RX =
  /(?:haşır\s+neşir|er\s+geç|az\s+çok|apar\s+topar|abuk\s+sabuk|paldır\s+küldür|yüz\s+yüze|yan\s+yana|el\s+ele|baş\s+başa|tek\s+tek|adım\s+adım|göz\s+göze)/iu;

function startsWithBrokenIdiomSecondWord(words) {
  if (!Array.isArray(words) || words.length < 1) return false;
  const first = String(words[0] || '').replace(/^["'“(]+|["'”),.;:!?…]+$/g, '').toLocaleLowerCase('tr-TR');
  return first === 'neşir' || first === 'topar' || first === 'sabuk' || first === 'küldür';
}

export function cleanMidSentenceFragment(text, { lang = 'tr', maxWords = 10, maxChars = 76 } = {}) {
  let s = balanceOrStripQuotes(normalizeEditorialText(text))
    .replace(/^[.,;:—–\-…\s]+/, '')
    .replace(/\.\.\.+$/, '')
    .trim();
  if (!s) return '';

  // Strip leading dangling connectors ("veya listeleri..." -> "listeleri...")
  let leadGuard = 0;
  while (FRAGMENT_LEADING_CONNECTORS_RX.test(s) && leadGuard < 2) {
    const next = s.replace(FRAGMENT_LEADING_CONNECTORS_RX, '').trim();
    if (next.split(/\s+/).length >= 3) s = next;
    else break;
    leadGuard++;
  }

  const hasCriticalEnd = CRITICAL_ENDING_PREDICATE_RX.test(s);
  const words = s.split(/\s+/).filter(Boolean);

  if (hasCriticalEnd && (words.length > maxWords || s.length > maxChars)) {
    // Trim from the FRONT (leading context/filler words) so the ending verb/negation is 100% preserved!
    const clauses = s
      .split(/[,;:—–]/)
      .map((c) => normalizeEditorialText(c).replace(FRAGMENT_LEADING_CONNECTORS_RX, '').trim())
      .filter((c) => c.split(/\s+/).length >= 3);
    const tailClause = clauses.length > 0 && CRITICAL_ENDING_PREDICATE_RX.test(clauses[clauses.length - 1])
      ? clauses[clauses.length - 1]
      : s;
    const kept = tailClause.split(/\s+/).filter(Boolean);
    while (kept.length > maxWords || (kept.join(' ').length > maxChars && kept.length > 3)) {
      // V4.2: Never split a 2-word Turkish idiom pair ("haşır neşir") by shifting off its first word!
      if (kept.length >= 2 && TR_PROTECTED_IDIOM_PAIRS_RX.test(`${kept[0]} ${kept[1]}`)) break;
      kept.shift();
    }
    while (kept.length > 3 && FRAGMENT_LEADING_CONNECTORS_RX.test(`${kept[0]} x`)) {
      kept.shift();
    }
    s = kept.join(' ');
  } else {
    // Prefer a complete internal clause if the sentence has natural punctuation boundaries
    if (words.length > maxWords) {
      const clauses = s
        .split(/[,;:—–]/)
        .map((c) => normalizeEditorialText(c).replace(FRAGMENT_LEADING_CONNECTORS_RX, '').trim())
        .filter((c) => c.split(/\s+/).length >= 3);
      const completeClause =
        clauses.find((c) => {
          const cw = c.split(/\s+/);
          const last = cw[cw.length - 1]?.replace(/[.,!?;:…)"'”’]+$/g, '').toLocaleLowerCase('tr-TR') || '';
          return cw.length >= 4 && cw.length <= maxWords && !FRAGMENT_TRAILING_INCOMPLETE.has(last);
        }) || clauses[0];
      if (completeClause) s = completeClause;
    }

    const fullSourceWords = s.split(/\s+/).filter(Boolean);
    s = truncateAtWordBoundary(s, maxChars, { maxWords });

    // V4.0 / V4.0.2 Dangling Quantifier/Adverb/Bare-Number Completion:
    // If truncation stopped on "milyonlarca", "tam", "karşıdaki", "bütün", "teknik", "dolandırıcıya", or a bare digit ("6"),
    // pull the immediately following noun/verb phrase from fullSourceWords (trimming leading filler from front)
    // so we NEVER display "...asla sadece 6", "...anahtarı karşıdaki", "...verilerinin tam", or "...arkasında milyonlarca"!
    const truncWords = s.split(/\s+/).filter(Boolean);
    if (truncWords.length >= 2 && truncWords.length < fullSourceWords.length) {
      let lastNorm = truncWords[truncWords.length - 1].replace(/[.,!?;:…)"'”’]+$/g, '').toLocaleLowerCase('tr-TR');
      let extIdx = truncWords.length;
      let added = 0;
      const isBareDigitOrDangling = (w) =>
        /^\d[\d.,]*$/.test(w) ||
        DANGLING_QUANTIFIER_MODIFIERS.has(w) ||
        /liralık|dolarlık|kişilik|sayfalık|saniyelik/iu.test(w) ||
        FRAGMENT_TRAILING_INCOMPLETE.has(w);
      while (added < 4 && extIdx < fullSourceWords.length && isBareDigitOrDangling(lastNorm)) {
        const nextW = fullSourceWords[extIdx++];
        truncWords.push(nextW);
        added++;
        lastNorm = nextW.replace(/[.,!?;:…)"'”’]+$/g, '').toLocaleLowerCase('tr-TR');
        if (!isBareDigitOrDangling(lastNorm)) {
          break;
        }
      }
      if (added > 0) {
        while (
          (truncWords.length > maxWords + 1 || truncWords.join(' ').length > maxChars + 14) &&
          truncWords.length > 4
        ) {
          if (TR_PROTECTED_IDIOM_PAIRS_RX.test(`${truncWords[0]} ${truncWords[1]}`)) break;
          truncWords.shift();
        }
        while (truncWords.length > 4 && FRAGMENT_LEADING_CONNECTORS_RX.test(`${truncWords[0]} x`)) {
          truncWords.shift();
        }
        s = truncWords.join(' ');
      }
    }
  }

  // Strip dangling trailing modifiers / incomplete tails ("...rastgele üretilen", "...içinde 50 bin", bare digit "6")
  // V4.0.2 / V4.2: STRICTLY protect fixed idioms like "görüşmek üzere" AND "haşır neşir olan"!
  const outWords = s.split(/\s+/).filter(Boolean);
  let tailGuard = 0;
  while (outWords.length > 3 && tailGuard < 6) {
    const rawLast = outWords[outWords.length - 1];
    const normLast = rawLast.replace(/[.,!?;:…)"'”’]+$/g, '').toLocaleLowerCase('tr-TR');
    const prevWord = (outWords[outWords.length - 2] || '').replace(/[.,!?;:…)"'”’]+$/g, '').toLocaleLowerCase('tr-TR');
    if (normLast === 'üzere' && /(?:görüşmek|olmak|başlamak|bitmek)$/iu.test(prevWord)) {
      break;
    }
    if (normLast === 'olan' && prevWord === 'neşir') {
      break;
    }
    const isDanglingNonNumericKisi = normLast === 'kişi' && !/\d/.test(prevWord);
    const isDanglingHataliSifre = normLast === 'şifre' && prevWord === 'hatalı';
    const isOrphanBareNumber = /^\d+$/.test(normLast) && !/(?:ad[ıi]m|madde|bölüm|otopsi|kural|faz|seviye|step|part|phase|level)/iu.test(prevWord);
    // Keep "50 bin TL" if followed by currency, but drop bare dangling tails
    if (FRAGMENT_TRAILING_INCOMPLETE.has(normLast) || isDanglingNonNumericKisi || isDanglingHataliSifre || isOrphanBareNumber) {
      // If we're about to drop "bin"/"milyon" preceded by a number, drop the orphan number only if there are >= 4 other words, otherwise keep the number+scale intact
      if ((normLast === 'bin' || normLast === 'milyon' || normLast === 'milyar') && /^\d/.test(outWords[outWords.length - 2] || '')) {
        if (lang === 'tr') {
          outWords[outWords.length - 1] = `${rawLast} hedef`;
        }
        break;
      }
      outWords.pop();
      tailGuard++;
    } else {
      break;
    }
  }

  // V4.2 Safety guard: if front-trimming somehow broke an idiom ("Neşir..."), restore from full normalized input
  if (startsWithBrokenIdiomSecondWord(outWords)) {
    const restored = truncateAtWordBoundary(balanceOrStripQuotes(normalizeEditorialText(text)), maxChars + 12, { maxWords: maxWords + 2 });
    return formatLocaleNumberInText(capitalizeSentenceStart(restored, lang), lang);
  }

  const finalStr = outWords.join(' ').replace(/[,;:\-—–]+$/, '').trim();
  return formatLocaleNumberInText(capitalizeSentenceStart(finalStr || s, lang), lang);
}

function buildShortCustomCaption(text, lang = 'en') {
  const clean = normalizeEditorialText(text);
  if (!clean) return '';
  return cleanMidSentenceFragment(clean, { lang, maxWords: 7, maxChars: 56 });
}

/**
 * V4.0: Extracts 3 grounded, spoken-text-bound stages for `cloud_pipeline`.
 * NEVER falls back to hardcoded "Numara & Liste Havuzu / Anlık Toplu Gönderim" on unrelated scenes.
 * Returns null if the sentence does not describe a real 3-step technical/system flow.
 */
export function deriveCloudPipelineStagesFromText(text, lang = 'tr') {
  const clean = normalizeEditorialText(text);
  if (!clean) return null;
  const isTr = lang === 'tr';

  const hasBrowser = /(tarayıcı|link|bağlantı|sayfa|tıkla|site|ekran|form|browser|click|page|link)/iu.test(clean);
  const hasRelay = /(arka plan|sunucu|panel|bot|otomasyon|akış|sistem|kod|veri|bulut|relay|server|backend|stream|pipeline|automat)/iu.test(clean);
  const hasBankOrAuth = /(banka|sms|3d\s*secure|doğrulama|onay|şifre|kart|ödeme|çekim|işlem|bank|otp|auth|card|payment)/iu.test(clean);
  const hasBulkLists = /(liste|havuz|numara|sızan|veri taban|database|list)/iu.test(clean) && /(toplu|gönder|dağıt|milyon|yüz bin|mass|blast|send)/iu.test(clean);

  // Case 1: Explicit Browser / Link -> Background Relay -> Bank / SMS flow
  if ((hasBrowser && hasBankOrAuth) || (hasBrowser && hasRelay) || (hasRelay && hasBankOrAuth)) {
    return isTr
      ? [
          {
            code: '01',
            title: hasBrowser ? 'Tarayıcı / Link' : 'Giriş Noktası',
            sub: /(kargo|15\s*tl)/iu.test(clean) ? 'Sahte kargo sayfası açılır' : 'Kullanıcı sahte sayfaya girer',
            mode: 'browser',
            url: /kargo|paket|teslimat/iu.test(clean) ? 'https://kargo-onay.example' : 'https://baglanti.example/giris',
          },
          {
            code: '02',
            title: /(bot|otomasyon)/iu.test(clean) ? 'Otomasyon Akışı' : 'Arka Plan Veri Akışı',
            sub: 'Girilen veriler anlık aktarılır',
            mode: 'terminal',
            url: 'ws://relay.node/stream',
          },
          {
            code: '03',
            title: /(3d|sms|şifre)/iu.test(clean) ? 'Banka / SMS Doğrulama' : 'Banka / Canlı İşlem',
            sub: /(38\.?500)/iu.test(clean) ? 'Gerçek tutar onaya düşer' : 'Gerçek işlem tetiklenir',
            mode: 'browser',
            url: 'https://banka-onay.tr',
            danger: true,
          },
        ]
      : [
          {
            code: '01',
            title: 'Browser / Link',
            sub: 'Target opens the cloned page',
            mode: 'browser',
            url: 'https://parcel-verify.co',
          },
          {
            code: '02',
            title: 'Background Relay',
            sub: 'Inputs stream live to operator',
            mode: 'terminal',
            url: 'ws://relay.node/stream',
          },
          {
            code: '03',
            title: 'Bank / SMS Auth',
            sub: 'Real transaction triggers live',
            mode: 'browser',
            url: 'https://bank-auth.com',
            danger: true,
          },
        ];
  }

  // Case 2: Explicit leaked lists + automation + mass sending
  if (hasBulkLists && hasRelay) {
    return isTr
      ? [
          { code: '01', title: 'Sızan Kayıtlar', sub: 'Hedef numaralar ayrıştırılır', mode: 'browser', url: 'db://leaked_list.sql' },
          { code: '02', title: 'Otomasyon Motoru', sub: 'Kopya linkler otomatik üretilir', mode: 'terminal', url: 'node://auto-gen' },
          { code: '03', title: 'Toplu SMS Akışı', sub: 'Binlerce cihaza aynı anda ulaşır', mode: 'browser', url: 'sms://gateway-out', danger: true },
        ]
      : [
          { code: '01', title: 'Leaked Records', sub: 'Target numbers are filtered', mode: 'browser', url: 'db://leaked_list.sql' },
          { code: '02', title: 'Automation Engine', sub: 'Cloned links generated at scale', mode: 'terminal', url: 'node://auto-gen' },
          { code: '03', title: 'Mass SMS Output', sub: 'Reaches thousands simultaneously', mode: 'browser', url: 'sms://gateway-out', danger: true },
        ];
  }

  // Case 3: Explicit 3-part clause split when text explicitly describes a multi-step system/pipeline
  if (/(sistem|süreç|aşama|adım|otomasyon|fabrika|akış|pipeline|process|workflow)/iu.test(clean)) {
    const rawParts = clean
      .split(/\s*(?:→|->|;|,|ve sonra|ardından|sonra)\s*/iu)
      .map((p) => cleanMidSentenceFragment(p, { lang, maxWords: 4, maxChars: 28 }))
      .filter((p) => p.split(/\s+/).length >= 2);
    if (rawParts.length >= 3) {
      return rawParts.slice(0, 3).map((part, idx) => ({
        code: `0${idx + 1}`,
        title: toTitlePhrase(part, lang),
        sub: isTr ? (idx === 0 ? 'İlk tetikleme' : idx === 1 ? 'Arka plan işleme' : 'Sonuç aşaması') : (idx === 0 ? 'Initial trigger' : idx === 1 ? 'Background step' : 'Final outcome'),
        mode: idx === 1 ? 'terminal' : 'browser',
        danger: idx === 2,
      }));
    }
  }

  return null;
}

function buildCustomScenePropsForText(sceneId, text, { lang = 'en', hatchWipe = 'none' } = {}) {
  const clean = normalizeEditorialText(text);
  const isTr = lang === 'tr';
  const safeId = ALLOWED_CUSTOM_SCENE_IDS.has(sceneId) ? sceneId : 'magnifying_glass_scan';
  const caption = buildShortCustomCaption(clean, lang);
  const metrics = extractMetricsFromSentence(clean);
  let badgeText = '';
  let tagLeft = '';
  let tagRight = '';
  const extra = {};

  if (safeId === 'cutout_calendar_wind') {
    const dm = clean.match(/(\d[\d.,]*)\s*(gün|yıl|ay|hafta|days?|years?|months?|weeks?)/i);
    if (dm) {
      badgeText = formatLocaleNumberInText(`${dm[1]} ${dm[2]}`, lang).toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US');
    } else {
      const ym = clean.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
      if (ym) badgeText = ym[1];
    }
  } else if (safeId === 'sms_phishing_hook') {
    const pm = clean.match(/(\d[\d.,]*\s*(?:TL|₺|\$|€)\s*\w*)/i);
    badgeText = pm ? formatLocaleNumberInText(pm[1].trim(), lang) : '';
    extra.smsBody = cleanMidSentenceFragment(clean, { lang, maxWords: 10, maxChars: 72 });
    extra.smsSender = /banka/iu.test(clean) ? (isTr ? 'BANKA' : 'BANK') : (isTr ? 'MESAJLAR' : 'MESSAGES');
  } else if (safeId === 'leaking_pipe_money') {
    const pm = clean.match(/([$€£₺]?\s*\d[\d.,]*\s*(?:TL|₺|USD|%|K|M)?)/i);
    badgeText = pm ? formatLocaleNumberInText(pm[1].trim(), lang) : isTr ? 'SIZINTI' : 'LEAK';
    tagLeft = isTr ? 'GELİR' : 'INFLOW';
    tagRight = isTr ? 'NET' : 'NET';
  } else if (safeId === 'iceberg_hidden_layers') {
    const clauses = extractGroundedClauses(clean, 4);
    const subClauses = clauses
      .slice(1, 4)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 6, maxChars: 38 }))
      .filter((c) => c && c.split(/\s+/).length >= 2);
    extra.surfaceLabel = cleanMidSentenceFragment(clauses[0] || clean, { lang, maxWords: 5, maxChars: 34 });
    extra.surfaceValue = metrics[0] ? normalizeDirectorCurrency(metrics[0].shortLabel) : '';
    extra.hiddenLayers = subClauses.length >= 2 ? subClauses : [];
    tagLeft = extra.surfaceLabel;
    tagRight = extra.hiddenLayers.join(' | ');
  } else if (safeId === 'magnifying_glass_scan') {
    badgeText = isTr ? 'İNCELEME' : 'INSPECT';
    tagRight = caption || (isTr ? 'Kritik kayıt satırı doğrulandı' : 'Critical record line flagged');
  } else if (safeId === 'domino_chain_trigger') {
    tagLeft = isTr ? 'TETİK' : 'TRIGGER';
    tagRight = isTr ? 'SONUÇ' : 'IMPACT';
  } else if (safeId === 'funnel_drop') {
    const uniqSorted = [...new Set(metrics.map((x) => Math.round(x.toValue)).filter((v) => v >= 10))].sort((a, b) => b - a);
    const fmtN = (v) => (isTr ? Math.round(v).toLocaleString('tr-TR') : Math.round(v).toLocaleString('en-US'));
    badgeText = isTr ? 'ÖLÇEK ANALİZİ' : 'FUNNEL DROP';
    if (uniqSorted.length >= 3) {
      extra.stages = [
        { label: isTr ? 'Gönderilen SMS' : 'Total Sent', value: fmtN(uniqSorted[0]) },
        { label: isTr ? 'Silen / Görmeyen' : 'Ignored / Deleted', value: fmtN(uniqSorted[1]) },
        { label: isTr ? 'Tuzağa Düşen' : 'Trapped', value: fmtN(uniqSorted[2]), highlight: true },
      ];
    } else if (uniqSorted.length === 2) {
      const totalV = uniqSorted[0];
      const secondV = uniqSorted[1];
      // If secondV > 50% of total (e.g. 99.500 out of 100.000), it's the eliminated/ignored tier -> trapped = total - second!
      const ignoredV = secondV > totalV * 0.5 ? secondV : Math.max(1, totalV - secondV);
      const trappedV = secondV > totalV * 0.5 ? Math.max(1, totalV - secondV) : secondV;
      extra.stages = [
        { label: isTr ? 'Gönderilen SMS' : 'Total Sent', value: fmtN(totalV) },
        { label: isTr ? 'Silen / Görmeyen' : 'Ignored / Deleted', value: fmtN(ignoredV) },
        { label: isTr ? 'Tuzağa Düşen' : 'Trapped', value: fmtN(trappedV), highlight: true },
      ];
    }
  } else if (safeId === 'threshold_scale') {
    const sorted = [...metrics].sort((a, b) => a.toValue - b.toValue);
    badgeText = '';
    if (sorted.length >= 2) {
      extra.smallValue = sorted[0].shortLabel;
      extra.largeValue = sorted[sorted.length - 1].shortLabel;
      extra.smallLabel = isTr ? 'İLK TUTAR' : 'INITIAL AMOUNT';
      extra.largeLabel = isTr ? 'GERÇEK TUTAR' : 'ACTUAL AMOUNT';
    } else if (sorted.length === 1) {
      extra.smallValue = sorted[0].shortLabel;
      extra.largeValue = cleanMidSentenceFragment(clean, { lang, maxWords: 3, maxChars: 24 });
      extra.smallLabel = isTr ? 'GÖRÜNEN' : 'VISIBLE';
      extra.largeLabel = isTr ? 'GERÇEK ETKİ' : 'REAL IMPACT';
    }
  } else if (safeId === 'saas_pricing_card') {
    const curr = metrics.find((x) => x.unitType === 'currency');
    badgeText = isTr ? 'HAZIR PAKET' : 'PHISHING-AS-A-SERVICE';
    if (curr) extra.price = curr.shortLabel;
    extra.planName = isTr ? 'Hazır Oltalama Kiti' : 'Turnkey Phishing Kit';
  } else if (safeId === 'countdown_respawn') {
    badgeText = isTr ? 'OTOMATİK YENİLENME' : 'AUTO-RESPAWN';
    const minM = clean.match(/(\d+)\s*(?:dakika|dk|minute)/i);
    if (minM) extra.timerStart = `0${Math.min(9, Number(minM[1]) || 3)}:00`;
  } else if (safeId === 'otp_trap_highlight') {
    const curr = metrics.find((x) => x.unitType === 'currency' && x.toValue >= 500);
    badgeText = isTr ? '3D SECURE TUZAĞI' : 'OTP TRAP';
    if (curr) extra.amount = curr.shortLabel;
  } else if (safeId === 'sms_thread_spoof') {
    badgeText = isTr ? 'SMS BİLDİRİMİ' : 'SMS ALERT';
    extra.senderName = /karakol|emniyet|polis|savcı|mahkeme|adliye|uyap/iu.test(clean)
      ? (isTr ? 'RESMİ ÇAĞRI' : 'OFFICIAL NOTICE')
      : /banka|hesap|bloke|kart/iu.test(clean)
        ? (isTr ? 'BANKA BİLDİRİMİ' : 'BANK ALERT')
        : /kargo|paket|teslimat/iu.test(clean)
          ? (isTr ? 'TESLİMAT BİLGİ' : 'DELIVERY')
          : (isTr ? 'BİLDİRİM' : 'MESSAGES');
    extra.legitMsg1 = /eski\s+mesaj|aynı\s+sohbet|sms\s+spoofing|gönderici\s+başlığı/iu.test(clean)
      ? (isTr ? 'Önceki resmi bilgilendirme kaydı.' : 'Previous verified notice on thread.')
      : '';
    extra.legitMsg2 = '';
    extra.spoofMsg = cleanMidSentenceFragment(clean, { lang, maxWords: 12, maxChars: 86 });
    extra.senderTag = /spoof|sahte|taklit|oltalama/iu.test(clean)
      ? (isTr ? 'SAHTE BAŞLIKLA SIZDI' : 'SPOOFED INJECTION')
      : (isTr ? 'YENİ SMS BİLDİRİMİ' : 'NEW SMS ALERT');
  } else if (safeId === 'fake_loading_spinner') {
    badgeText = isTr ? 'SAHTE BEKLEME' : 'FAKE LOADING';
  } else if (safeId === 'card_cvv_anatomy') {
    badgeText = isTr ? 'KART VERİSİ' : 'CARD ANATOMY';
  } else if (safeId === 'live_keystroke_stream') {
    badgeText = isTr ? 'CANLI AKIŞ' : 'LIVE STREAM';
  } else if (safeId === 'database_leak_grid') {
    badgeText = isTr ? 'VERİ SIZINTISI' : 'DATA BREACH';
  } else if (safeId === 'network_broadcast_blast') {
    const topM = [...metrics].sort((a, b) => b.toValue - a.toValue)[0];
    badgeText = isTr ? 'TOPLU GÖNDERİM' : 'MASS BROADCAST';
    if (topM) extra.countLabel = isTr ? `${topM.toValue.toLocaleString('tr-TR')} HEDEF` : `${topM.toValue.toLocaleString('en-US')} TARGETS`;
  } else if (safeId === 'browser_address_bar') {
    badgeText = isTr ? 'ALAN ADI KONTROLÜ' : 'DOMAIN CHECK';
  } else if (safeId === 'shield_lock_rules') {
    badgeText = isTr ? 'KORUNMA KURALLARI' : 'DEFENSE RULES';
  } else if (safeId === 'myth_vs_reality') {
    badgeText = isTr ? 'GERÇEK TABLO' : 'MYTH VS REALITY';
  } else if (safeId === 'split_screen_compare') {
    badgeText = isTr ? 'İKİ EKRAN' : 'TWO SCREENS';
  } else if (safeId === 'escalation_curve') {
    badgeText = isTr ? 'TIRMANAN RİSK' : 'ESCALATION';
  } else if (safeId === 'progressive_checklist') {
    badgeText = isTr ? 'KONTROL LİSTESİ' : 'CHECKLIST';
  } else if (safeId === 'numbered_step_card') {
    badgeText = isTr ? 'ADIM' : 'STEP';
  } else if (safeId === 'revenue_split_chain') {
    badgeText = isTr ? 'GELİR & RİSK PAYLAŞIMI' : 'REVENUE SPLIT';
  } else if (safeId === 'cross_border_route') {
    badgeText = isTr ? 'SINIR ÖTESİ ROTA' : 'CROSS-BORDER ROUTE';
  } else if (safeId === 'cognitive_fatigue_meter') {
    badgeText = isTr ? 'DİKKAT & YORGUNLUK KADRANI' : 'ATTENTION METER';
  } else if (safeId === 'key_handover') {
    badgeText = isTr ? 'KENDİ ELİNLE ANAHTAR TESLİMİ' : 'KEY HANDOVER';
  } else if (safeId === 'middleman_proxy') {
    badgeText = isTr ? 'ORTADAKİ ARACI (PROXY)' : 'LIVE RELAY PROXY';
  } else if (safeId === 'horizontal_timeline') {
    badgeText = isTr ? 'ZAMANSAL EVRİM' : 'EVOLUTION';
  } else if (safeId === 'logistics_volume') {
    badgeText = isTr ? 'GÜNLÜK KARGO HACMİ' : 'DAILY VOLUME';
  } else if (safeId === 'donut_breakdown') {
    badgeText = isTr ? 'DAĞILIM ANALİZİ' : 'BREAKDOWN';
  } else if (safeId === 'multi_bar_rank') {
    badgeText = isTr ? 'KARŞILAŞTIRMA SIRALAMASI' : 'RANKING';
    if (metrics.length >= 2) {
      extra.items = [...metrics]
        .sort((a, b) => b.toValue - a.toValue)
        .slice(0, 4)
        .map((m, idx) => ({
          label: localizeDirectorBadge(m.badge || (isTr ? `KALEM ${idx + 1}` : `ITEM ${idx + 1}`), lang),
          value: Math.max(1, m.toValue),
          display: m.shortLabel,
          highlight: idx === 0,
        }));
    }
  } else if (safeId === 'hidden_cost_stack') {
    badgeText = isTr ? 'GİZLİ MALİYET YIĞINI' : 'HIDDEN COST';
  } else if (safeId === 'subscription_cycle') {
    badgeText = isTr ? 'ABONELİK DÖNGÜSÜ' : 'SUBSCRIPTION CYCLE';
  } else if (safeId === 'balance_ledger') {
    badgeText = isTr ? 'RİSK TERAZİSİ' : 'RISK BALANCE';
    const sorted = [...metrics].sort((a, b) => a.toValue - b.toValue);
    if (sorted.length >= 2) {
      extra.leftValue = sorted[0].shortLabel;
      extra.rightValue = sorted[sorted.length - 1].shortLabel;
    }
  } else if (safeId === 'decision_branch') {
    badgeText = isTr ? 'KARAR AĞACI' : 'DECISION TREE';
    const derivedBranch = deriveDecisionBranchFromText(clean, lang);
    if (derivedBranch) {
      Object.assign(extra, derivedBranch);
    }
  } else if (safeId === 'cloud_pipeline') {
    badgeText = isTr ? 'VERİ AKIŞI' : 'SYSTEM FLOW';
    const derivedStages = deriveCloudPipelineStagesFromText(clean, lang);
    if (derivedStages) {
      extra.stages = derivedStages;
    }
  } else if (safeId === 'timeline_chapter_stamp') {
    const low = clean.toLocaleLowerCase('tr-TR');
    let timeStamp = '00:00';
    let progressFrac = 0.25;
    let toneHint = 'amber';
    const minWordMap = { sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5 };
    const minM = low.match(/(?:dakika|minute)\s+(sıfır|bir|iki|üç|dört|beş|altı|zero|one|two|three|four|five|\d+)/iu);
    const laterM = low.match(/(bir|iki|üç|dört|beş|altı|\d+)\s+(dakika|saat|gün|hafta|ay|yıl|minutes?|hours?|days?|months?|years?)\s+(?:sonra|later)/iu);
    if (minM) {
      const rawN = minM[1].toLocaleLowerCase('tr-TR');
      const num = /^\d+$/.test(rawN) ? Number(rawN) : (minWordMap[rawN] ?? 0);
      timeStamp = `00:0${Math.min(9, num)}`;
      progressFrac = Math.min(0.95, 0.18 + num * 0.19);
      if (num >= 4) toneHint = 'danger';
    } else if (laterM) {
      const rawN = laterM[1].toLocaleLowerCase('tr-TR');
      const num = /^\d+$/.test(rawN) ? Number(rawN) : (minWordMap[rawN] ?? 3);
      const u = laterM[2].toLocaleLowerCase('tr-TR');
      const unitLbl = /ay|month/i.test(u)
        ? (isTr ? 'AY' : 'MO')
        : /yıl|year/i.test(u)
          ? (isTr ? 'YIL' : 'YR')
          : /saat|hour/i.test(u)
            ? (isTr ? 'SAAT' : 'HR')
            : /gün|day/i.test(u)
              ? (isTr ? 'GÜN' : 'DAY')
              : (isTr ? 'DK' : 'MIN');
      timeStamp = `+${num} ${unitLbl}`;
      progressFrac = 0.86;
      toneHint = 'danger';
    } else if (/bugün|today/iu.test(low)) {
      timeStamp = isTr ? 'BUGÜN' : 'TODAY';
      progressFrac = 1.0;
      toneHint = 'danger';
    }
    const strippedEvt = clean
      .replace(/^(?:dakika\s+\S+|(?:bir|iki|üç|dört|beş|\d+)\s+(?:dakika|saat|gün|ay|yıl)\s+sonra|(?:ve\s+)?(?:şimdi\s+)?bugüne?\S*)[.,:;\-—–\s]*/iu, '')
      .trim();
    extra.timeStamp = timeStamp;
    extra.progressFrac = progressFrac;
    extra.tone = toneHint;
    extra.eventLabel = strippedEvt
      ? cleanMidSentenceFragment(strippedEvt, { lang, maxWords: 6, maxChars: 44 })
      : (isTr ? 'ZAMAN AKIŞI' : 'TIMELINE MARKER');
  } else if (safeId === 'telegram_job_scam') {
    const rangeM = clean.match(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(?:[-–]|ile|ila)\s*(\d{1,3}(?:\.\d{3})+|\d+)\s*(?:tl|lira|₺)/iu);
    const singleCurr = metrics.find((m) => m.unitType === 'currency');
    const hasArbitrage = /arbitraj|kripto/iu.test(clean);
    extra.channelName = hasArbitrage
      ? (isTr ? 'Kripto & Arbitraj Grubu' : 'Crypto Arbitrage Group')
      : (isTr ? 'Mesaj Kanalı' : 'Message Channel');
    extra.memberCount = isTr ? 'Grup · Aktif' : 'Group · Active';
    extra.offerTitle = rangeM
      ? (isTr ? `Günlük ${rangeM[1]} – ${rangeM[2]} TL Komisyon` : `Daily ${rangeM[1]} – ${rangeM[2]} Commission`)
      : singleCurr
        ? (isTr ? `${normalizeDirectorCurrency(singleCurr.shortLabel)} Kazanç Vaadi` : `${singleCurr.shortLabel} Offer`)
        : cleanMidSentenceFragment(clean, { lang, maxWords: 7, maxChars: 52 });
    const clauseLines = clean
      .split(/[,;:—–]|\b(?:ve|ama|diyerek)\b/iu)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 9, maxChars: 68 }))
      .filter((c) => c && c.split(/\s+/).length >= 3)
      .slice(0, 3);
    if (clauseLines.length > 0) extra.offerLines = clauseLines;
  } else if (safeId === 'money_layering_web') {
    const currMetrics = metrics.filter((m) => m.unitType === 'currency').sort((a, b) => b.toValue - a.toValue);
    const hasIban = /iban/iu.test(clean);
    const hasCrypto = /usdt|trc20|kripto|soğuk\s+cüzdan|p2p/iu.test(clean);
    const hasCurr = currMetrics.length > 0 && currMetrics[0].toValue >= 100;
    const totalAmt = hasCurr ? currMetrics[0].toValue : null;
    const fmtAmt = (n) => (isTr ? `${Math.round(n).toLocaleString('tr-TR')} TL` : `$${Math.round(n).toLocaleString('en-US')}`);
    extra.sourceLabel = hasIban ? (isTr ? 'Kiralık IBAN' : 'Rented IBAN') : (isTr ? 'İlk Hesap' : 'Entry Account');
    extra.sourceAmount = totalAmt
      ? fmtAmt(totalAmt)
      : cleanMidSentenceFragment(clean, { lang, maxWords: 3, maxChars: 24 }) || (isTr ? 'Ana Transfer' : 'Main Transfer');
    extra.midNodes = totalAmt
      ? (isTr
          ? [
              { label: 'Ara Hesap', amount: fmtAmt(totalAmt * 0.2) },
              { label: 'Ön Ödemeli Cüzdan', amount: fmtAmt(totalAmt * 0.3) },
              { label: hasIban ? '3. Ara IBAN' : '3. Ara Hesap', amount: fmtAmt(totalAmt * 0.5) },
            ]
          : [
              { label: 'Mule Account', amount: fmtAmt(totalAmt * 0.2) },
              { label: 'Prepaid Wallet', amount: fmtAmt(totalAmt * 0.3) },
              { label: '3rd Shell Account', amount: fmtAmt(totalAmt * 0.5) },
            ])
      : (isTr
          ? [
              { label: 'Ara Hesaplar', amount: 'Hızlı Dağıtım' },
              { label: 'Ön Ödemeli Cüzdan', amount: 'Katmanlama' },
              { label: hasCrypto ? 'Kripto Borsası' : 'Farklı Banka', amount: 'İz Karartma' },
            ]
          : [
              { label: 'Relay Accounts', amount: 'Rapid Split' },
              { label: 'Prepaid Wallet', amount: 'Layering' },
              { label: hasCrypto ? 'Crypto Exchange' : 'External Bank', amount: 'Obfuscation' },
            ]);
    extra.cryptoTitle = hasCrypto ? 'USDT · TRC20' : (isTr ? 'Nihai Hedef' : 'Final Destination');
    extra.cryptoSub = hasCrypto ? (isTr ? 'P2P · Soğuk Cüzdan' : 'P2P · Cold Wallet') : (isTr ? 'İz Kayboluyor' : 'Trail Vanishes');
  } else if (safeId === 'case_file_explosion') {
    const countM = clean.match(/\b(12|on\s+iki|10|on|8|sekiz|6|altı|9|dokuz)\s+(?:ayrı|mağdur|dosya|dava)/iu);
    const wordToNum = { 'on iki': 12, on: 10, sekiz: 8, altı: 6, dokuz: 9 };
    let fileCount = 6;
    if (countM) {
      const k = countM[1].toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
      fileCount = /^\d+$/.test(k) ? Number(k) : (wordToNum[k] || 12);
    }
    const hasTck = /tck|158/iu.test(clean);
    const hasIban = /iban|hesap/iu.test(clean);
    const hasYears = /4\s+yıldan\s+10|hapis|ağır\s+ceza/iu.test(clean);
    extra.fileCount = Math.max(4, Math.min(12, fileCount));
    extra.originTitle = hasIban ? (isTr ? '1 HESAP' : '1 ACCOUNT') : (isTr ? '1 KAYNAK' : '1 SOURCE');
    extra.originSub = isTr ? `${extra.fileCount} Ayrı Dosya` : `${extra.fileCount} Separate Cases`;
    extra.lawCode = hasTck ? 'TCK 158/1-f' : (isTr ? 'AĞIR CEZA' : 'CRIMINAL FILE');
    extra.penaltyTag = hasYears ? (isTr ? '4–10 YIL / DOSYA' : '4–10 YRS / CASE') : (isTr ? `${extra.fileCount} AYRI DOSYA` : `${extra.fileCount} CASES`);
  } else if (safeId === 'triangle_scam_diagram') {
    extra.topLabel = isTr ? 'Dolandırıcı' : 'Scammer';
    extra.leftLabel = isTr ? 'Mağdur' : 'Victim';
    extra.rightLabel = isTr ? 'Senin Hesabın' : 'Your Account';
  } else if (safeId === 'urgency_countdown') {
    badgeText = isTr ? 'SÜRE DOLUYOR · ACİLİYET' : 'URGENCY PRESSURE';
  } else if (safeId === 'notification_flood') {
    badgeText = isTr ? 'BİLDİRİM GÜRÜLTÜSÜ' : 'NOTIFICATION FLOOD';
    extra.alertTitle = cleanMidSentenceFragment(clean, { lang, maxWords: 5, maxChars: 38 });
    extra.alertBody = cleanMidSentenceFragment(clean, { lang, maxWords: 9, maxChars: 64 });
  } else if (safeId === 'trust_badge_illusion') {
    badgeText = '';
    const urlM = clean.match(/https?:\/\/[^\s]+|[a-z0-9-]+\.(?:com|net|org|xyz|co|io|gov|tr)\b/i);
    if (urlM) extra.url = urlM[0];
    extra.stamp = isTr ? 'SAHTE ARAYÜZ' : 'SPOOFED UI';
    const sigs = clean
      .split(/[,;:—–]|\b(?:ve|ile)\b/iu)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 5, maxChars: 42 }))
      .filter((c) => c && c.split(/\s+/).length >= 2)
      .slice(0, 3);
    if (sigs.length >= 2) extra.signals = sigs;
  } else if (safeId === 'redacted_dossier') {
    badgeText = isTr ? 'ARAŞTIRMA DOSYASI' : 'CASE DOSSIER';
    const docClauses = clean
      .split(/[,;:—–]|\b(?:ve|ama|çünkü|fakat|ancak)\b/iu)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 9, maxChars: 72 }))
      .filter((c) => c && c.split(/\s+/).length >= 3)
      .slice(0, 3);
    extra.lines =
      docClauses.length >= 2
        ? docClauses.map((txt, idx) => ({
            text: txt,
            reveal: idx === docClauses.length - 1,
            accent: idx === docClauses.length - 1 ? 'danger' : 'amber',
          }))
        : [
            { text: cleanMidSentenceFragment(clean, { lang, maxWords: 10, maxChars: 74 }), reveal: true, accent: 'amber' },
          ];
  } else if (safeId === 'contract_clause_zoom') {
    badgeText = isTr ? 'KRİTİK SATIR ODAĞI' : 'CRITICAL LINE';
    extra.focusLine = cleanMidSentenceFragment(clean, { lang, maxWords: 10, maxChars: 72 });
  } else if (safeId === 'verdict_stamp_card') {
    badgeText = isTr ? 'OTOPSİ BULGUSU' : 'FINDING';
    extra.title = caption || (isTr ? 'Temel bulgu doğrulandı.' : 'Core finding confirmed.');
    extra.stamp = isDangerTone(clean) ? (isTr ? 'TUZAK' : 'TRAP') : (isTr ? 'KANITLANDI' : 'CONFIRMED');
  } else if (safeId === 'pros_cons_matrix') {
    badgeText = isTr ? 'GÖRÜNEN VS GERÇEK' : 'SURFACE VS REALITY';
    const contrastParts = clean
      .split(/(?:^|[^\p{L}\p{N}])(?:ama|oysa|fakat|ancak|yerine|karşısında|but|however|whereas|instead)(?=$|[^\p{L}\p{N}])|[,;:—–]/iu)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 7, maxChars: 54 }))
      .filter((c) => c && c.split(/\s+/).length >= 2);
    if (contrastParts.length >= 2) {
      extra.leftItems = [contrastParts[0]];
      extra.rightItems = [contrastParts[1]];
    } else {
      extra.fallbackText = cleanMidSentenceFragment(clean, { lang, maxWords: 12, maxChars: 86 });
      extra.requireGroundedData = true;
    }
  } else if (safeId === 'cause_effect_chain') {
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    const toStep = (c) => {
      const t = cleanMidSentenceFragment(c, { lang, maxWords: 5, maxChars: 36 });
      const d = c && c.length > t.length + 6 ? cleanMidSentenceFragment(c, { lang, maxWords: 10, maxChars: 68 }) : '';
      return { title: t, detail: d !== t ? d : '' };
    };
    // V5.0: NEVER mechanically split a single clause at midpoint! Require >=2 real clauses.
    if (clauses.length >= 3) {
      extra.step1 = toStep(clauses[0]);
      extra.step2 = toStep(clauses[1]);
      extra.step3 = toStep(clauses[2]);
    } else if (clauses.length === 2) {
      extra.step1 = toStep(clauses[0]);
      extra.step2 = toStep(clauses[1]);
    }
  } else if (safeId === 'myth_vs_fact_split') {
    const parts = clean
      .split(/(?:^|[^\p{L}\p{N}])(?:ama|oysa|fakat|ancak|aslında|gerçekte|yerine|aksine|değil|but|however|actually|instead)(?=$|[^\p{L}\p{N}])|[,;:—–]/iu)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 8, maxChars: 56 }))
      .filter((c) => c && c.split(/\s+/).length >= 2);
    extra.mythTitle = isTr ? 'Görünen İddia' : 'Surface Claim';
    extra.factTitle = isTr ? 'Gerçek Tablo' : 'Actual Reality';
    // V5.0: Require 2 genuinely distinct sides (never duplicate single phrase!)
    if (parts.length >= 2) {
      extra.mythPoints = [parts[0]];
      extra.factPoints = parts.slice(1, 3);
    } else {
      extra.mythPoints = [];
      extra.factPoints = [];
    }
  } else if (safeId === 'consequence_cascade') {
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    if (clauses.length >= 3) {
      const trig = clauses[0];
      extra.trigger = {
        title: cleanMidSentenceFragment(trig, { lang, maxWords: 5, maxChars: 36 }),
        detail: trig.length > 42 ? cleanMidSentenceFragment(trig, { lang, maxWords: 9, maxChars: 64 }) : '',
      };
      extra.effects = clauses.slice(1, 5).map((c) => ({
        title: cleanMidSentenceFragment(c, { lang, maxWords: 6, maxChars: 44 }),
        detail: '',
      }));
    } else {
      extra.trigger = null;
      extra.effects = [];
    }
  } else if (safeId === 'spotlight_dossier_profile') {
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    if (clauses.length >= 3) {
      extra.centerTitle = cleanMidSentenceFragment(clauses[0], { lang, maxWords: 4, maxChars: 28 });
      extra.centerSub = metrics[0] ? normalizeDirectorCurrency(metrics[0].shortLabel) : '';
      extra.signals = clauses.slice(1, 5).map((c) => ({
        title: cleanMidSentenceFragment(c, { lang, maxWords: 4, maxChars: 30 }),
        detail: '',
      }));
    } else {
      extra.centerTitle = '';
      extra.signals = [];
    }
  } else if (safeId === 'funnel_breakdown') {
    const sorted = [...metrics].sort((a, b) => b.toValue - a.toValue);
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    if (sorted.length >= 2) {
      extra.stages = sorted.slice(0, 3).map((m, idx) => ({
        label: cleanMidSentenceFragment(clauses[idx] || m.badge || '', { lang, maxWords: 5, maxChars: 36 }),
        value: normalizeDirectorCurrency(m.shortLabel),
        note: '',
      })).filter((s) => s.label && s.label.length >= 2);
    } else if (clauses.length >= 3) {
      extra.stages = clauses.slice(0, 3).map((c, idx) => ({
        label: cleanMidSentenceFragment(c, { lang, maxWords: 6, maxChars: 42 }),
        value: `0${idx + 1}`,
        note: '',
      }));
    } else {
      extra.stages = [];
    }
  } else if (safeId === 'risk_multiplier_bars') {
    const sorted = [...metrics].sort((a, b) => a.toValue - b.toValue);
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    extra.title = cleanMidSentenceFragment(clean, { lang, maxWords: 7, maxChars: 48 });
    if (sorted.length >= 2) {
      extra.bars = sorted.slice(0, 4).map((m, idx, arr) => ({
        label: cleanMidSentenceFragment(clauses[idx] || m.badge || '', { lang, maxWords: 4, maxChars: 26 }),
        value: normalizeDirectorCurrency(m.shortLabel),
        numericValue: m.toValue,
        highlight: idx === arr.length - 1,
      })).filter((b) => b.label);
    } else {
      // V5.0: NEVER fabricate 1x/2x/3x bars from chopped words!
      extra.bars = [];
    }
  } else if (safeId === 'decision_fork') {
    const derived = deriveDecisionBranchFromText(clean, lang);
    if (derived) {
      extra.situation = derived.rootText;
      extra.wrongTitle = isTr ? 'Riskli Hamle' : 'Risky Move';
      extra.wrongDetail = derived.leftDesc;
      extra.rightTitle = isTr ? 'Doğru Refleks' : 'Safe Reflex';
      extra.rightDetail = derived.rightDesc;
    } else {
      const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
      if (clauses.length >= 3) {
        extra.situation = cleanMidSentenceFragment(clauses[0], { lang, maxWords: 7, maxChars: 52 });
        extra.wrongTitle = isTr ? 'Yanlış Refleks' : 'Wrong Move';
        extra.wrongDetail = cleanMidSentenceFragment(clauses[1], { lang, maxWords: 8, maxChars: 58 });
        extra.rightTitle = isTr ? 'Doğru Hamle' : 'Right Reflex';
        extra.rightDetail = cleanMidSentenceFragment(clauses[2], { lang, maxWords: 8, maxChars: 58 });
      } else {
        extra.situation = '';
        extra.wrongTitle = '';
        extra.wrongDetail = '';
        extra.rightTitle = '';
        extra.rightDetail = '';
      }
    }
  } else if (safeId === 'entity_network_radar') {
    const clauses = extractGroundedClauses(clean, 5).filter((c) => c.split(/\s+/).length >= 2);
    if (clauses.length >= 3) {
      extra.hub = {
        title: cleanMidSentenceFragment(clauses[0], { lang, maxWords: 4, maxChars: 26 }),
        sub: metrics[0] ? normalizeDirectorCurrency(metrics[0].shortLabel) : '',
      };
      extra.nodes = clauses.slice(1, 5).map((lbl, idx, arr) => ({
        label: cleanMidSentenceFragment(lbl, { lang, maxWords: 4, maxChars: 26 }),
        sub: '',
        danger: idx === arr.length - 1,
      }));
    } else {
      extra.hub = null;
      extra.nodes = [];
    }
  } else if (safeId === 'timeline_horizontal_steps') {
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    // V5.0: Require >= 2 genuine multi-word clauses; NEVER chop a single short sentence in half!
    extra.steps =
      clauses.length >= 2
        ? clauses.slice(0, 4).map((c, idx) => ({
            tag: `0${idx + 1}`,
            title: cleanMidSentenceFragment(c, { lang, maxWords: 5, maxChars: 34 }),
            note: c.length > 38 ? cleanMidSentenceFragment(c, { lang, maxWords: 8, maxChars: 54 }) : '',
          }))
        : [];
  } else if (safeId === 'checklist_shield_rules') {
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    extra.title = cleanMidSentenceFragment(clauses[0] || clean, { lang, maxWords: 4, maxChars: 28 });
    extra.rules =
      clauses.length >= 2
        ? clauses.slice(0, 4).map((c, idx) => ({
            num: `0${idx + 1}`,
            text: cleanMidSentenceFragment(c, { lang, maxWords: 9, maxChars: 64 }),
          }))
        : [];
  } else if (safeId === 'versus_balance_scale') {
    const sorted = [...metrics].sort((a, b) => a.toValue - b.toValue);
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    if (sorted.length >= 2 || clauses.length >= 2) {
      extra.lightValue = sorted[0] ? normalizeDirectorCurrency(sorted[0].shortLabel) : '';
      extra.heavyValue = sorted.length >= 2 ? normalizeDirectorCurrency(sorted[sorted.length - 1].shortLabel) : '';
      extra.lightLabel = cleanMidSentenceFragment(clauses[0] || (sorted[0]?.badge || ''), { lang, maxWords: 5, maxChars: 36 });
      extra.heavyLabel = cleanMidSentenceFragment(clauses[1] || (sorted[sorted.length - 1]?.badge || ''), { lang, maxWords: 5, maxChars: 36 });
    } else {
      extra.lightLabel = '';
      extra.heavyLabel = '';
    }
  } else if (safeId === 'percentage_donut_gauge') {
    // V5.0: NEVER fabricate %80 when sentence has no real percentage!
    const pctM = metrics.find((m) => m.unitType === 'percent');
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    if (pctM) {
      extra.percent = Math.min(100, Math.max(1, Math.round(pctM.toValue)));
      extra.centerLabel = cleanMidSentenceFragment(clauses[0] || pctM.badge || clean, { lang, maxWords: 3, maxChars: 22 });
      extra.breakdown = clauses.slice(0, 3).map((c) => ({
        label: cleanMidSentenceFragment(c, { lang, maxWords: 5, maxChars: 36 }),
        value: '',
      }));
    } else {
      extra.percent = 0;
      extra.centerLabel = '';
      extra.breakdown = [];
    }
  } else if (safeId === 'bank_ledger_freeze') {
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    extra.rows =
      clauses.length >= 2
        ? clauses.slice(0, 3).map((lbl, idx) => ({
            label: cleanMidSentenceFragment(lbl, { lang, maxWords: 6, maxChars: 44 }),
            amount: metrics[idx] ? normalizeDirectorCurrency(metrics[idx].shortLabel) : '',
            status: idx === clauses.length - 1 ? (isTr ? 'İNCELEMEDE' : 'FLAGGED') : '',
          }))
        : [];
    extra.stampLabel = /bloke|dondur/iu.test(clean) ? (isTr ? 'BLOKE EDİLDİ' : 'FROZEN') : (isTr ? 'İNCELEME' : 'UNDER REVIEW');
  } else if (safeId === 'legal_article_card') {
    const codeM = clean.match(/\b(?:TCK|TBK|VUK|CMK|MASAK)\s*\d+(?:\/[\da-z-]+)?/iu);
    const penM = clean.match(/\d+\s*(?:[-–]|ile|ila|yıldan)\s*\d+\s*yıl(?:a|lık)?/iu);
    extra.code = codeM ? codeM[0].toUpperCase() : (isTr ? 'HUKUKİ SORUMLULUK' : 'LEGAL LIABILITY');
    extra.penalty = penM ? penM[0] : (metrics[0] ? normalizeDirectorCurrency(metrics[0].shortLabel) : cleanMidSentenceFragment(clean, { lang, maxWords: 4, maxChars: 28 }));
    extra.summary = cleanMidSentenceFragment(clean, { lang, maxWords: 12, maxChars: 84 });
  } else if (safeId === 'psych_trigger_meter') {
    // V5.0: NEVER chop random sentence words into %62/%78/%94! ONLY emit real conceptual psychological triggers!
    const lowP = clean.toLocaleLowerCase('tr-TR');
    const conceptualTriggers = [];
    if (/kolay\s+(?:para|kazanç|gelir)|komisyon|zahmetsiz|hızlı\s+kazanç|easy\s+money/iu.test(lowP)) {
      conceptualTriggers.push({ label: isTr ? 'Kolay Kazanç Vaadi' : 'Easy Money Bait', level: 82, tone: 'amber' });
    }
    if (/aciliyet|acele|hemen|dakika|süre|vakit|panik|urgency|rush|panic/iu.test(lowP)) {
      conceptualTriggers.push({ label: isTr ? 'Aciliyet Baskısı' : 'Urgency Pressure', level: 88, tone: 'danger' });
    }
    if (/korku|tehdit|ceza|bloke|panik|kaybetme|fear|threat/iu.test(lowP)) {
      conceptualTriggers.push({ label: isTr ? 'Korku & Panik Tetiklemesi' : 'Fear Trigger', level: 86, tone: 'danger' });
    }
    if (/güven|resmi|kurumsal|yasal|şirket|masum|trust|official|legitimate/iu.test(lowP)) {
      conceptualTriggers.push({ label: isTr ? 'Sahte Kurumsal Güvence' : 'False Institutional Trust', level: 76, tone: 'amber' });
    }
    if (/mantık|dikkat|yorgun|sorgula|algı|psikoloji|manipül|karar\s+mekaniz|cognitive|attention/iu.test(lowP)) {
      conceptualTriggers.push({ label: isTr ? 'Mantık Filtresi Kapanması' : 'Critical Filter Bypass', level: 90, tone: 'danger' });
    }
    extra.triggers = conceptualTriggers.length >= 2 ? conceptualTriggers.slice(0, 3) : [];
  } else if (safeId === 'before_after_state') {
    const parts = clean
      .split(/(?:^|[^\p{L}\p{N}])(?:ama|oysa|fakat|ancak|sonra|ardından|yerine|aslında|but|then|instead|now)(?=$|[^\p{L}\p{N}])|[,;:—–]/iu)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 7, maxChars: 52 }))
      .filter((c) => c && c.split(/\s+/).length >= 2);
    // V5.0: Require 2 distinct states (NEVER copy parts[0] onto afterTitle!)
    if (parts.length >= 2) {
      extra.beforeTitle = parts[0];
      extra.beforeDetail = '';
      extra.afterTitle = parts[1];
      extra.afterDetail = parts[2] || '';
    } else {
      extra.beforeTitle = '';
      extra.afterTitle = '';
    }
  } else if (safeId === 'alert_radar_pulse') {
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    if (clauses.length >= 3) {
      extra.exposedTarget = cleanMidSentenceFragment(clauses[0], { lang, maxWords: 4, maxChars: 28 });
      extra.exposedSub = cleanMidSentenceFragment(clauses[1], { lang, maxWords: 5, maxChars: 34 });
      extra.hiddenNodes = clauses.slice(1, 5).map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 4, maxChars: 26 }));
    } else {
      extra.exposedTarget = '';
      extra.hiddenNodes = [];
    }
  } else if (safeId === 'stat_trio_strip') {
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    // V5.0: ONLY populate stat_trio_strip from >= 2 real spoken metrics (NEVER word-chopped 01/02/03!)
    if (metrics.length >= 2) {
      extra.stats = metrics.slice(0, 3).map((m, idx, arr) => ({
        value: normalizeDirectorCurrency(m.shortLabel),
        label: cleanMidSentenceFragment(clauses[idx] || m.badge || '', { lang, maxWords: 4, maxChars: 28 }),
        accent: idx === arr.length - 1 ? 'danger' : idx === 1 ? 'amber' : 'none',
      })).filter((s) => s.value && s.label);
    } else {
      extra.stats = [];
    }
  } else if (safeId === 'chain_weakest_link') {
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    // V5.0: Require >= 3 genuine multi-word clauses; NEVER chop single words ("Türk" / "Ceza" / "Kanunu")!
    extra.links =
      clauses.length >= 3
        ? clauses.slice(0, 4).map((l) => cleanMidSentenceFragment(l, { lang, maxWords: 4, maxChars: 28 }))
        : [];
    extra.weakIndex = Math.max(0, extra.links.length - 1);
  } else if (safeId === 'quote_verdict_spotlight') {
    const parts = clean
      .split(/(?:^|[^\p{L}\p{N}])(?:ama|oysa|fakat|ancak|aslında|gerçekte|but|however|actually)(?=$|[^\p{L}\p{N}])|[,;:—–]/iu)
      .map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 10, maxChars: 72 }))
      .filter((c) => c && c.split(/\s+/).length >= 2);
    extra.quote = parts[0] || cleanMidSentenceFragment(clean, { lang, maxWords: 11, maxChars: 76 });
    extra.speaker = '';
    extra.realityNote = parts[1] || '';
  } else if (safeId === 'evidence_timeline_grid') {
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    extra.events =
      clauses.length >= 2
        ? clauses.slice(0, 3).map((c, idx) => ({
            time: `0${idx + 1}`,
            title: cleanMidSentenceFragment(c, { lang, maxWords: 6, maxChars: 44 }),
            note: '',
          }))
        : [];
  } else if (safeId === 'cost_vs_penalty_bars') {
    const sorted = [...metrics].sort((a, b) => a.toValue - b.toValue);
    const clauses = extractGroundedClauses(clean, 2).filter((c) => c.split(/\s+/).length >= 2);
    if (sorted.length >= 2 || clauses.length >= 2) {
      extra.gainLabel = cleanMidSentenceFragment(clauses[0] || (sorted[0]?.badge || ''), { lang, maxWords: 5, maxChars: 38 });
      extra.gainValue = sorted[0] ? normalizeDirectorCurrency(sorted[0].shortLabel) : '';
      extra.costLabel = cleanMidSentenceFragment(clauses[1] || (sorted[sorted.length - 1]?.badge || ''), { lang, maxWords: 5, maxChars: 38 });
      extra.costValue = sorted.length >= 2 ? normalizeDirectorCurrency(sorted[sorted.length - 1].shortLabel) : '';
    } else {
      extra.gainLabel = '';
      extra.costLabel = '';
    }
  } else if (safeId === 'pressure_funnel_card') {
    const clauses = extractGroundedClauses(clean, 3).filter((c) => c.split(/\s+/).length >= 2);
    extra.title = cleanMidSentenceFragment(clauses[0] || clean, { lang, maxWords: 6, maxChars: 44 });
    extra.steps =
      clauses.length >= 2
        ? clauses.slice(0, 3).map((c) => ({
            label: cleanMidSentenceFragment(c, { lang, maxWords: 6, maxChars: 44 }),
            detail: '',
          }))
        : [];
  } else if (safeId === 'shadow_actor_hierarchy') {
    const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
    if (clauses.length >= 3) {
      extra.topActor = cleanMidSentenceFragment(clauses[0], { lang, maxWords: 4, maxChars: 28 });
      extra.midActors = clauses.slice(1, 3).map((c) => cleanMidSentenceFragment(c, { lang, maxWords: 3, maxChars: 24 }));
      extra.bottomTarget = cleanMidSentenceFragment(clauses[clauses.length - 1], { lang, maxWords: 4, maxChars: 30 });
    } else {
      extra.topActor = '';
      extra.midActors = [];
      extra.bottomTarget = '';
    }
  } else if (safeId === 'warning_rule_callout') {
    const clauses = extractGroundedClauses(clean, 2);
    extra.ruleCode = isTr ? 'KRİTİK KURAL' : 'CRITICAL RULE';
    extra.headline = cleanMidSentenceFragment(clauses[0] || clean, { lang, maxWords: 8, maxChars: 58 });
    extra.subNote = clauses[1] ? cleanMidSentenceFragment(clauses[1], { lang, maxWords: 10, maxChars: 72 }) : '';
  }

  return {
    sceneId: safeId,
    caption,
    badgeText,
    tagLeft,
    tagRight,
    hatchWipe: ALLOWED_HATCH_WIPES.has(hatchWipe) ? hatchWipe : 'none',
    ...extra,
  };
}

export function pickCustomSceneForText(
  text,
  { lang = 'en', tone = 'documentary', usedIds = new Set(), lastSceneId = '', shortVideo = false } = {}
) {
  const clean = normalizeEditorialText(text);
  const preferredCategory = tone === 'story' ? 'story' : 'documentary';
  const isStrictDocTone = tone === 'investigative' || tone === 'documentary';
  const scored = [];

  for (const rule of CUSTOM_SCENE_RULES) {
    // STRICT GENRE LOCK (V3.7 Bug 5):
    // - story tone ONLY picks story cutouts
    // - investigative / documentary tone 100% FORBIDS story cutouts (cutout_home_window, cutout_two_cups_table, etc.)!
    if (tone === 'story' && rule.category !== 'story') continue;
    if (isStrictDocTone && rule.category !== 'documentary') continue;
    // numbered_step_card is managed exclusively by detectAndAssignNumberedSteps for real 1-2-3 sequences
    if (rule.id === 'numbered_step_card') continue;
    // V3.8.1: NEVER pick unsourced percentage charts (multi_bar_rank / donut_breakdown) unless sentence has >= 2 real numeric/percent values!
    if ((rule.id === 'multi_bar_rank' || rule.id === 'donut_breakdown') && extractMetricsFromSentence(clean).length < 2) continue;
    // V3.8.1: subscription_cycle ONLY when subscription / monthly rent / renewal is explicitly discussed
    if (rule.id === 'subscription_cycle' && !/(abonelik|aylık kira|otomatik yenilen|yenileme|subscription|monthly fee)/iu.test(clean)) continue;
    // V4.0: cloud_pipeline ONLY when real context-bound stages can be extracted from the spoken text (never generic pool boilerplate!)
    if (rule.id === 'cloud_pipeline' && !deriveCloudPipelineStagesFromText(clean, lang)) continue;
    // V4.0.2 / V4.3 Strict Topic & Completeness Gates:
    if (rule.id === 'verdict_stamp_card' && isForbiddenVerdictScene(clean)) continue;
    if (rule.id === 'pros_cons_matrix' && !/(?:^|[^\p{L}\p{N}])(?:ama|oysa|fakat|ancak|yerine|karşısında|but|however|whereas|instead)(?=$|[^\p{L}\p{N}])/iu.test(clean)) continue;
    if (rule.id === 'leaking_pipe_money' && !/(?:maaş|brüt|net\s+gelir|vergi\s+kesinti|bütçe|fatura|abonelik\s+gider|salary|gross.*net|tax\s+deduction|budget\s+leak)/iu.test(clean)) continue;
    if (rule.id === 'magnifying_glass_scan' && !hasEnoughMagnifierDetail(clean)) continue;
    if (FINANCE_ONLY_SCENE_IDS.has(rule.id) && !isFinanceSceneContext(clean)) continue;
    if (rule.id === 'urgency_countdown' && !isUrgencySceneContext(clean)) continue;
    if (rule.id === 'decision_branch' && !deriveDecisionBranchFromText(clean, lang)) continue;

    const concreteHit = Boolean(rule.concreteRx && rule.concreteRx.test(clean));
    const abstractHit = Boolean(rule.rx && rule.rx.test(clean));
    const hit = concreteHit || abstractHit;
    let score = concreteHit
      ? rule.concreteWeight || 116
      : abstractHit
        ? rule.weight || 88
        : rule.category === preferredCategory
          ? 54
          : 38;
    if (concreteHit && abstractHit) score += 4;
    if (rule.category === preferredCategory) score += 8;
    if (rule.id === lastSceneId) score -= 999;
    if (shortVideo && usedIds.has(rule.id)) score -= 500;
    else if (usedIds.has(rule.id)) score -= 120;
    scored.push({ rule, score, hit, concreteHit });
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score < 20) return null;

  return {
    sceneId: best.rule.id,
    category: best.rule.category,
    score: best.score,
    hit: best.hit,
    props: buildCustomScenePropsForText(best.rule.id, clean, { lang }),
  };
}

/**
 * Picks ONLY from the 46 local Lucide icons in icon-registry.js (NEVER legacy car_alert/car!).
 */
function pickRollingCounterIcon(metric, sentence) {
  const lower = String(sentence || '').toLocaleLowerCase('tr-TR');
  const isTlMetric =
    /\b(tl|lira)\b|₺/iu.test(`${metric?.prefix || ''} ${metric?.suffix || ''} ${metric?.shortLabel || ''} ${lower}`) &&
    !/\$|\b(usd|dolar)\b/iu.test(`${metric?.prefix || ''} ${metric?.suffix || ''}`);
  if (isTlMetric) return 'wallet';
  if (metric?.kind === 'currency' || metric?.prefix === '$' || metric?.prefix === '€') return 'dollar';
  if (metric?.kind === 'percent' || metric?.suffix === '%') return 'percent';
  if (/\b(second|minute|hour|day|week|month|time|saniye|dakika|saat)\b/i.test(lower)) return 'clock';
  if (/\b(view|watch|izlenme)\b/i.test(lower)) return 'eye';
  if (/\b(follower|user|subscriber|customer|takipçi|kullanıcı)\b/i.test(lower)) return 'user';
  if (/\b(code|script|api|render|fps|frame|engine)\b/i.test(lower)) return 'zap';
  if (isDangerTone(sentence)) return 'alert';
  if (isGoalTone(sentence)) return 'target';
  return 'none';
}

function hasMixedUnitsInBarChart(props) {
  const bars =
    Array.isArray(props?.items) && props.items.length > 0
      ? props.items
      : Array.isArray(props?.bars)
        ? props.bars
        : [];
  if (bars.length < 2) return true;

  const prefixes = new Set(bars.map((b) => String(b.prefix ?? props.prefix ?? '').trim()));
  const suffixes = new Set(bars.map((b) => String(b.suffix ?? props.suffix ?? '').trim()));
  if (prefixes.size > 1 || suffixes.size > 1) return true;

  const classifyLabel = (lbl) => {
    const l = String(lbl || '').toLowerCase();
    if (/\$|€|£|dollar|usd|euro|fund|cash|money|revenue|income|cost|price|lira|dolar|para|gelir/.test(l)) return 'currency';
    if (/follow|sub|user|member|client|customer|view|takip|abone|kullanıcı/.test(l)) return 'audience';
    if (/day|week|month|year|hour|gün|hafta|ay|yıl/.test(l)) return 'time';
    return 'generic';
  };
  const cats = new Set(bars.map((b) => classifyLabel(b.label)).filter((c) => c !== 'generic'));
  if (cats.size > 1) return true;
  return false;
}

// ============================================================================
// SAFE NARRATIVE BUILDERS (Zero word-chopping, zero triple-repeated labels!)
// ============================================================================

function buildDistilledHeadline(text, maxWords = 8, maxChars = 64) {
  const lang = /[çğıöşüÇĞİÖŞÜ]/.test(String(text || '')) ? 'tr' : 'en';
  return cleanMidSentenceFragment(text, { lang, maxWords, maxChars });
}

function buildHeadlineCardForSentence(text, { badge = '', source = '', date = '' } = {}) {
  const clean = normalizeEditorialText(text);
  const category = source || pickCategoryTag(clean);
  const explicitDate = date || pickExplicitDateOrDay(clean);
  let safeBadge = badge || (isDangerTone(clean) ? 'ALERT' : isGoalTone(clean) ? 'GOAL' : 'FOCUS');
  if (safeBadge.toUpperCase() === category.toUpperCase()) safeBadge = 'NOTE';
  const headline = buildDistilledHeadline(clean, 9, 72);
  return {
    source: category,
    date: explicitDate && explicitDate.toUpperCase() !== category.toUpperCase() ? explicitDate : '',
    badge: safeBadge,
    headline,
    highlightText: pickHighlightPhrase(headline),
    excerpt: '',
    roughEmphasis: { type: 'circle', color: '#D93829' },
  };
}

function buildCalloutZoomForSentence(text, { sourceLabel = '', calloutNote = '' } = {}) {
  const clean = normalizeEditorialText(text);
  const shortQuote = truncateAtWordBoundary(clean, 86, { maxWords: 12 });
  const src = sourceLabel || pickCategoryTag(clean);
  const note = calloutNote && calloutNote.toUpperCase() !== src.toUpperCase() ? calloutNote : '';
  return {
    sourceLabel: src,
    contextTop: '',
    highlightQuote: shortQuote,
    contextBottom: '',
    calloutNote: note,
    imagePath: '',
  };
}

function buildGroundedQuoteCard(text) {
  const clean = normalizeEditorialText(text);
  const emotional = isEmotionalOrPersonalTone(clean);
  const quote = capitalizeSentenceStart(truncateAtWordBoundary(clean, 138, { maxWords: 18 }));
  return {
    kicker: emotional ? '' : pickCategoryTag(clean),
    quote,
    highlightWord: pickHighlightPhrase(quote),
    attribution: pickExplicitDateOrDay(clean),
    icon: emotional ? 'feather' : isDangerTone(clean) ? 'alert' : 'sparkles',
    footerVisual: 'auto',
  };
}

function buildGroundedKineticBeat(text) {
  const clean = normalizeEditorialText(text);
  const emotional = isEmotionalOrPersonalTone(clean);
  const clipped = capitalizeSentenceStart(truncateAtWordBoundary(clean, 138, { maxWords: 18 }));
  const mood = isDangerTone(clean) ? 'warning' : isGoalTone(clean) ? 'accent' : 'neutral';
  return {
    kicker: emotional ? '' : pickCategoryTag(clean),
    text: clipped,
    highlightWord: pickHighlightPhrase(clipped),
    mood,
    icon: emotional ? 'heart' : mood === 'warning' ? 'alert' : mood === 'accent' ? 'sparkles' : '',
    footerVisual: 'auto',
  };
}

/**
 * STRICT code_window builder: returns NULL unless genuine technical/CLI/API/bug concepts
 * allow realistic, non-fake code/log lines (NEVER emits `const step1 = "..."`!).
 */
function buildRealisticCodeWindowOrNull(text) {
  const clean = normalizeEditorialText(text);
  const lower = clean.toLocaleLowerCase('tr-TR');

  const fileMatch = clean.match(/\b([a-zA-Z0-9_-]+\.(?:js|ts|py|json|sh|md|html|css|env|mp4))\b/i);
  const cliMatch = clean.match(/\b(npm run [\w:-]+|node [\w./-]+|git (?:commit|push|status|add)|ffmpeg\b|ffprobe\b|curl\b)/i);
  const techTools = Array.from(
    new Set(
      (clean.match(/\b(Rough\.js|Playwright|FFmpeg|Whisper|Express|Gemini|Groq|Node\.js|GSAP|Canvas|JSON|HTTP \d{3}|ProRes|localhost:\d+)\b/gi) || [])
    )
  );
  const hasRealBug = /\b(regex|crash|error|bug|timeout|token limit|truncated|json|http \d{3}|drift|sync|chunk|api)\b/i.test(lower);

  if (!fileMatch && !cliMatch && techTools.length === 0 && !hasRealBug) {
    return null;
  }

  if (cliMatch || /\b(terminal|ffmpeg|ffprobe|npm|git|render|command)\b/i.test(lower)) {
    const cmd = cliMatch ? cliMatch[0] : techTools.some((t) => /ffmpeg/i.test(t)) ? 'ffmpeg -f concat -i list.txt -c:v copy out.mp4' : 'npm run build-v2';
    const toolTag = techTools.slice(0, 3).join(' · ') || 'v2-pipeline';
    const isErr = /\b(fail|error|crash|bug|drift|truncat|broken)\b/i.test(lower);
    return {
      filename: 'terminal',
      language: 'bash',
      codeLines: [
        `$ ${cmd}`,
        `[engine] active stack: ${toolTag}`,
        isErr ? '[warn] issue detected -> applying fix' : '[ok] frame-accurate pipeline verified',
        '[done] exit code 0',
      ],
      highlightLine: isErr ? 3 : 1,
      callout: isErr ? 'Fix applied' : 'Live pipeline',
    };
  }

  const filename = fileMatch ? fileMatch[1] : 'pipeline.js';
  const isJson = filename.endsWith('.json') || (/\bjson\b/i.test(lower) && !fileMatch);
  if (isJson) {
    return {
      filename: fileMatch ? fileMatch[1] : 'scene-plan.json',
      language: 'json',
      codeLines: [
        '{',
        '  "responseMimeType": "application/json",',
        '  "strictSceneIndex": true,',
        '  "cooldown": 3',
        '}',
      ],
      highlightLine: 3,
      callout: 'Strict JSON lock',
    };
  }

  if (techTools.length > 0) {
    const primary = techTools[0];
    const secondary = techTools[1] || 'Canvas';
    return {
      filename,
      language: 'js',
      codeLines: [
        `import { render } from "./${filename.replace(/\.js$/, '')}.js";`,
        `const engine = init({ primary: "${primary}", target: "${secondary}" });`,
        'await engine.syncTimestamps({ driftToleranceMs: 50 });',
        'return engine.export1080p({ fps: 30 });',
      ],
      highlightLine: 2,
      callout: `${primary} integration`,
    };
  }

  return null;
}

/**
 * STRICT versus_split builder: returns NULL unless an explicit structural contrast pivot exists
 * with two genuine clean noun/verb phrases (NEVER produces "THE DIRECTOR VS THAN 45%").
 */
function buildStrictVersusSplitOrNull(text) {
  const clean = normalizeEditorialText(text).replace(/[.!?]+$/, '').trim();
  const pivotMatch = clean.match(/\b(instead of|rather than|versus|vs\.?|compared to|yerine|karşısında)\b/i);
  if (!pivotMatch) return null;

  const idx = pivotMatch.index;
  const leftRaw = clean.slice(0, idx).replace(/[,;:\s]+$/, '').trim();
  const rightRaw = clean.slice(idx + pivotMatch[0].length).replace(/^[,;:\s]+/, '').trim();
  if (leftRaw.split(/\s+/).length < 2 || rightRaw.split(/\s+/).length < 2) return null;

  const leftPts = extractGroundedClauses(leftRaw, 2).map((p) => toTitlePhrase(p, 4, 28)).filter(Boolean);
  const rightPts = extractGroundedClauses(rightRaw, 2).map((p) => toTitlePhrase(p, 4, 28)).filter(Boolean);
  if (leftPts.length === 0 || rightPts.length === 0) return null;

  const leftIsNeg = /\b(no|not|never|old|slow|bad|fail|agency|agencies|loan|beg|manual|eski|yavaş)\b/i.test(leftRaw);
  return {
    title: 'COMPARISON',
    left: {
      heading: leftIsNeg ? 'OLD WAY' : 'OPTION A',
      points: leftPts,
      tone: leftIsNeg ? 'negative' : 'neutral',
    },
    right: {
      heading: leftIsNeg ? 'NEW WAY' : 'OPTION B',
      points: rightPts,
      tone: 'positive',
    },
  };
}

/**
 * STRICT process_flow builder: returns NULL unless >= 3 genuine comma/sequence steps exist in the sentence.
 */
function buildStrictProcessFlowOrNull(text) {
  const clean = normalizeEditorialText(text);
  const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
  if (clauses.length < 3) return null;

  const steps = clauses.slice(0, 4).map((c, idx, arr) => {
    const words = c.split(/\s+/).filter(Boolean);
    const label = truncateAtWordBoundary(words.slice(0, 2).join(' ').toUpperCase(), 18, { maxWords: 2 });
    const sublabel = words.length > 2 ? toTitlePhrase(words.slice(2).join(' '), 3, 22) : '';
    return { label, sublabel, highlight: idx === arr.length - 1 };
  });
  return {
    title: 'WORKFLOW',
    steps,
  };
}

function buildGroundedChecklistOrNull(text) {
  const clean = normalizeEditorialText(text);
  const clauses = extractGroundedClauses(clean, 4).filter((c) => c.split(/\s+/).length >= 2);
  if (clauses.length < 2) return null;
  const items = clauses.slice(0, 4).map((c) => {
    const isNeg = /\b(no|not|never|without|don't|cannot|can't|zero|avoid|stop|yok|değil|asla)\b/i.test(c);
    return { text: toTitlePhrase(c, 5, 34), status: isNeg ? 'cross' : 'check' };
  });
  return { title: pickCategoryTag(clean), subtitle: '', items };
}

function buildGroundedBrowserCard(text) {
  const clean = normalizeEditorialText(text);
  const urlMatch = clean.match(/(?:https?:\/\/)?(?:localhost:\d+|[a-zA-Z0-9-]+\.(?:com|io|dev|ai|org|net|app)(?:\/[^\s.,!?]+)?)/i);
  let url = urlMatch ? urlMatch[0].replace(/^https?:\/\//i, '') : '';
  if (!url) {
    if (/\b(x\.com|twitter|tweet)\b/i.test(clean)) url = 'x.com/timeline';
    else if (/\b(youtube|yt)\b/i.test(clean)) url = 'youtube.com/studio';
    else if (/\b(tiktok)\b/i.test(clean)) url = 'tiktok.com/creator';
    else if (/\b(instagram)\b/i.test(clean)) url = 'instagram.com/profile';
    else url = 'localhost:3001';
  }
  const metrics = extractMetricsFromSentence(clean);
  const metricPill =
    metrics.length > 0
      ? metrics
          .slice(0, 2)
          .map((m) => (m.badge && !UNIT_ONLY_LABELS.has(m.badge.toLowerCase()) ? `${m.shortLabel} ${toTitlePhrase(m.badge, 1, 14)}` : m.shortLabel))
          .join(' • ')
      : '';
  const title = buildDistilledHeadline(clean, 7, 52);
  return {
    url,
    badge: isDangerTone(clean) ? 'ALERT' : 'LIVE',
    title,
    body: '',
    metricPill,
    calloutStyle: metricPill ? 'circle' : 'none',
    icon: /\b(youtube|video|play)\b/i.test(clean) ? 'video' : 'globe',
  };
}

function buildGroundedSocialToast(text) {
  const clean = normalizeEditorialText(text);
  const lower = clean.toLocaleLowerCase('tr-TR');
  const metrics = extractMetricsFromSentence(clean);
  const isNeg = isDangerTone(clean) || /\b(0|zero|no |none|reject|fail|error|bug|sıfır|hata|ret|eksik|iade|borç|askı|engellendi|durduruldu)\b/iu.test(lower);
  const isPos = !isNeg && /\b(paid|payout|earned|sold|gained|jumped|growth|launched|kazan|ödeme|artış)\b/i.test(lower);
  const tone = isNeg ? 'negative' : isPos ? 'positive' : 'neutral';

  const pickIcon = () => {
    if (/\b(dollar|\$|stripe|payout|payment|fund|revenue|para|ödeme|fiş|receipt)\b/i.test(lower)) return 'receipt';
    if (/\b(like|heart|beğeni)\b/i.test(lower)) return 'heart';
    if (/\b(view|izlenme|watch)\b/i.test(lower)) return 'eye';
    if (/\b(follower|takipçi|user|subscriber|abone)\b/i.test(lower)) return 'user';
    if (/\b(bug|error|fail|crash|hata)\b/i.test(lower)) return 'bug';
    if (/\b(message|email|dm|mesaj|inbox)\b/i.test(lower)) return 'message';
    return 'bell';
  };

  const toasts = [];
  if (metrics.length >= 2) {
    metrics.slice(0, 2).forEach((mt) => {
      toasts.push({
        icon: sanitizeIconName(mt.unitType === 'currency' ? 'dollar' : pickIcon(), 'bell'),
        app: mt.badge || 'STATS',
        title: buildDistilledHeadline(clean, 5, 38),
        subtitle: pickCategoryTag(clean),
        value: mt.shortLabel,
        tone: mt.toValue === 0 ? 'negative' : tone,
      });
    });
  } else {
    const quotedMatch = clean.match(/["“]([^"”]{10,130})["”]/);
    const richBody = quotedMatch
      ? normalizeEditorialText(quotedMatch[1])
      : clean.length >= 16
        ? truncateAtWordBoundary(clean, 112, { maxWords: 16 })
        : pickExplicitDateOrDay(clean) || 'Live feed';
    const isTrToast = /[çğıöşü]|\b(kargo|bildirim|adres|ücret|mesaj|banka|şifre)\b/iu.test(clean);
    const isCargo = /\b(kargo|teslimat|adres|paket|parcel|delivery)\b/iu.test(clean);
    toasts.push({
      icon: sanitizeIconName(isCargo ? 'receipt' : pickIcon(), 'bell'),
      app: isCargo
        ? (isTrToast ? 'KARGO-BİLGİ' : 'PARCEL ALERT')
        : /\b(stripe|bank|banka|payout)\b/i.test(lower)
          ? (isTrToast ? 'BANKA' : 'BANK')
          : /\b(x\.com|twitter|follower)\b/i.test(lower)
            ? 'SOCIAL'
            : isTrToast
              ? 'MESAJLAR'
              : 'MESSAGES',
      title: isCargo
        ? (isTrToast ? 'Kargo Bildirimi' : 'Delivery Alert')
        : buildDistilledHeadline(clean, 6, 42),
      subtitle: richBody,
      value: metrics[0] ? normalizeDirectorCurrency(metrics[0].shortLabel) : '',
      timeAgo: isTrToast ? 'şimdi' : 'now',
      tone,
    });
  }

  const isTrKicker = /[çğıöşü]|\b(kargo|bildirim|adres|ücret|mesaj|banka|şifre)\b/iu.test(clean);
  return {
    kicker: isTrKicker ? 'YENİ BİLDİRİM' : 'NOTIFICATIONS',
    toasts,
  };
}

/**
 * Generates a strictly safe narrative graphic ONLY from SAFE_NARRATIVE_TEMPLATES
 * (kinetic_beat, quote_card, callout_zoom, headline_card) — NEVER chops prose into fake charts/code/flows!
 */
function buildSafeNarrativeFallback(template, text) {
  const clean = normalizeEditorialText(text);
  if (template === 'quote_card') return buildGroundedQuoteCard(clean);
  if (template === 'callout_zoom') return buildCalloutZoomForSentence(clean);
  if (template === 'headline_card') return buildHeadlineCardForSentence(clean);
  return buildGroundedKineticBeat(clean);
}

export function generateBrollHint(excerpt = '', { lang = 'en' } = {}) {
  const isTr = lang === 'tr';
  const l = String(excerpt || '').toLocaleLowerCase('tr-TR');
  if (!l.trim()) {
    return isTr ? 'Genel atmosferik B-Roll veya ekran kaydı (2-4s)' : 'General atmospheric B-roll or screen recording (2–4s)';
  }
  if (l.includes('follower') || l.includes('takipçi') || l.includes('no company cares')) {
    return isTr ? 'Ekran kaydı: Sosyal medya profilinde takipçi sayısı yakın çekim (2s)' : 'Screen recording: close-up of follower count on profile (2s)';
  }
  if (l.includes('code') || l.includes('engine') || l.includes('ai')) {
    return isTr ? 'Ekran kaydı: Editör / terminal render akışı hızlı çekim' : 'Screen recording: fast timelapse of code editor / terminal render';
  }
  if (l.includes('zero') || l.includes('dollar') || l.includes('fund') || l.includes('cost')) {
    return isTr ? 'Ekran kaydı: Banka/Stripe bakiye veya maliyet tablosu' : 'Screen recording: bank/Stripe balance or real expense breakdown';
  }
  return isTr ? 'Anlatımı destekleyen 2-3 saniyelik B-Roll kesiti' : 'Fast 2–3s supporting B-roll cut or screen recording';
}

/**
 * Scores ONLY genuinely supported templates for a sentence (ZERO word-chopping!).
 */
// ============================================================================
// PHASE 4A: 5 CHANNEL-CORE TEMPLATE BUILDERS & 2-STAGE 6-FAMILY CLASSIFIER
// ============================================================================

function pickCueWordFromText(text, preferRegex = null) {
  const words = normalizeEditorialText(text)
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9çğıöşü]+|[^a-z0-9çğıöşü]+$/gi, ''))
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w.toLowerCase()));
  if (words.length === 0) return '';
  if (preferRegex) {
    const m = words.find((w) => preferRegex.test(w));
    if (m) return m.toLowerCase();
  }
  return words[0].toLowerCase();
}

function buildClaimAutopsyForSentence(text) {
  const clean = normalizeEditorialText(text);
  const claim = truncateAtWordBoundary(clean, 86, { maxWords: 12 });
  const parts = [];
  const clauses = clean
    .split(/[,;—–]|\b(?:but|yet|however|while|actually|ama|fakat|ancak|oysa)\b/i)
    .map((c) => normalizeEditorialText(c))
    .filter((c) => c.split(/\s+/).length >= 3);

  const isDebunk = /(false|myth|fake|lie|wrong|never|broken|fail|zero|unverified|yalan|yanlış|boş|sıfır|çürüt)/i.test(clean);
  const isVerified = /(verified|proven|confirmed|true|works|doğru|kanıtlandı|çalışıyor)/i.test(clean);

  if (clauses.length >= 2) {
    parts.push({
      text: truncateAtWordBoundary(clauses[0], 42, { maxWords: 6 }),
      verdict: isDebunk ? 'shaky' : 'holds',
      note: isDebunk ? 'Bold claim' : 'Core premise',
      at: pickCueWordFromText(clauses[0]),
    });
    parts.push({
      text: truncateAtWordBoundary(clauses[1], 42, { maxWords: 6 }),
      verdict: isDebunk ? 'false' : isVerified ? 'holds' : 'shaky',
      note: isDebunk ? 'Fails reality check' : isVerified ? 'Backed by evidence' : 'Needs proof',
      at: pickCueWordFromText(clauses[1]),
    });
    if (clauses[2]) {
      parts.push({
        text: truncateAtWordBoundary(clauses[2], 42, { maxWords: 6 }),
        verdict: /missing|no data|no source|zero|yok|eksik/i.test(clauses[2]) ? 'missing' : 'shaky',
        note: 'Evidence gap',
        at: pickCueWordFromText(clauses[2]),
      });
    }
  } else {
    parts.push({
      text: truncateAtWordBoundary(clean, 40, { maxWords: 5 }),
      verdict: isDebunk ? 'false' : 'shaky',
      note: isDebunk ? 'Contradicted' : 'Unchecked promise',
      at: pickCueWordFromText(clean),
    });
    parts.push({
      text: 'Primary source proof',
      verdict: isVerified ? 'holds' : 'missing',
      note: isVerified ? 'Confirmed' : 'Not provided',
      at: '',
    });
  }

  return {
    kicker: 'CLAIM AUTOPSY',
    claim,
    parts: parts.slice(0, 4),
    finalStamp: isDebunk ? 'FALSE' : isVerified ? 'VERIFIED' : 'UNVERIFIED',
  };
}

function buildDocumentForensicsForSentence(text) {
  const clean = normalizeEditorialText(text);
  const isTrTxt = /[çğıöşüÇĞİÖŞÜ]/.test(clean);
  const isSms = /(?:^|[^\p{L}\p{N}])(sms|mesaj|bildirim|kargo|telefon|whatsapp|link|onay kodu|kısa mesaj)(?=$|[^\p{L}\p{N}])/iu.test(clean);
  const isLog = /\b(log|stdout|stderr|error|trace|crash|stack|system|server|kayıt)\b/i.test(clean);
  const isEmail = !isSms && /\b(email|inbox|mail|eposta|e-posta)\b/i.test(clean);
  const isTerms = /\b(terms|tos|policy|fine print|clause|contract|agreement|sözleşme|madde)\b/i.test(clean);
  const docType = isSms
    ? (isTrTxt ? 'SMS BİLDİRİMİ' : 'SMS MESSAGE')
    : isLog
      ? (isTrTxt ? 'SİSTEM KAYDI' : 'SYSTEM LOG')
      : isEmail
        ? (isTrTxt ? 'E-POSTA' : 'EMAIL')
        : isTerms
          ? (isTrTxt ? 'SÖZLEŞME' : 'TERMS OF SERVICE')
          : (isTrTxt ? 'BELGE KESİTİ' : 'DOCUMENT EXCERPT');

  const clauses = clean
    .split(/[,;:—–]|\b(?:and|but|which|where|ve|ama)\b/i)
    .map((c) => truncateAtWordBoundary(c, 64, { maxWords: 10 }))
    .filter((c) => c.split(/\s+/).length >= 3);

  const lines = [];
  if (clauses.length >= 3) {
    lines.push(...clauses.slice(0, 4));
  } else {
    lines.push(
      isLog ? '[INFO] Session pipeline initialized' : isTerms ? 'Section 4.1: Standard terms apply to all accounts.' : 'Header: Recorded entry on file.',
      truncateAtWordBoundary(clean, 66, { maxWords: 11 }),
      isLog ? '[WARN] Verification check flagged mismatch' : isTerms ? 'Section 4.2: Hidden exceptions override the headline.' : 'Note: Subject to manual audit.'
    );
  }

  const focusIdx = 1;
  const markType = /\b(redact|hidden|censored|secret|gizli)\b/i.test(clean)
    ? 'redact'
    : /\b(error|wrong|false|fail|mismatch|hata|yanlış)\b/i.test(clean)
      ? 'circle'
      : 'highlight';

  return {
    docType,
    title: truncateAtWordBoundary(toTitlePhrase(clean, 4) || docType, 38, { maxWords: 5 }),
    lines: lines.slice(0, 5),
    marks: [
      {
        lineIndex: Math.min(focusIdx, lines.length - 1),
        type: markType,
        note: markType === 'circle' ? 'Flagged detail' : markType === 'redact' ? 'Hidden clause' : 'Key line',
        at: pickCueWordFromText(clean),
      },
    ],
    stamp: /\b(fail|error|false|rejected|denied|hata|red)\b/i.test(clean) ? 'FLAGGED' : '',
  };
}

function buildChatThreadForSentence(text) {
  const clean = normalizeEditorialText(text);
  const header = /\b(claude)\b/i.test(clean)
    ? 'CLAUDE'
    : /\b(gemini)\b/i.test(clean)
      ? 'GEMINI FLASH'
      : /\b(chatgpt|gpt)\b/i.test(clean)
        ? 'CHATGPT'
        : 'AI ASSISTANT';

  const parts = clean
    .split(/\b(?:and it replied|it replied|it said|it told me|it answered|replied|answered|responded|dedi|yanıtladı|cevap verdi)\b[:,]?\s*/i)
    .map((s) => normalizeEditorialText(s))
    .filter(Boolean);

  const userMsg =
    parts.length >= 2
      ? truncateAtWordBoundary(parts[0], 90, { maxWords: 14 })
      : truncateAtWordBoundary(`Prompt: ${clean}`, 90, { maxWords: 14 });
  const aiMsg =
    parts.length >= 2
      ? truncateAtWordBoundary(parts[1], 100, { maxWords: 16 })
      : truncateAtWordBoundary(clean, 100, { maxWords: 16 });

  const isError = /\b(hallucinat|wrong|made up|invented|fake|error|bug|broke|uydurdu|yanlış|hata)\b/i.test(clean);
  const phrase = pickCueWordFromText(aiMsg);

  return {
    header,
    messages: [
      { role: 'user', text: userMsg, at: pickCueWordFromText(userMsg) },
      { role: 'ai', text: aiMsg, at: phrase },
    ],
    flag: phrase
      ? {
          messageIndex: 1,
          phrase,
          note: isError ? 'Unverified output' : 'Key AI response',
          tone: isError ? 'error' : 'insight',
        }
      : null,
  };
}

function buildCausalChainForSentence(text) {
  const clean = normalizeEditorialText(text);
  const parts = clean
    .split(/\b(?:because|which led to|led to|triggered|caused|which caused|which forced|resulted in|and then|so that|then|sonucunda|tetikledi|yüzünden|bu yüzden)\b/i)
    .map((p) => truncateAtWordBoundary(p, 28, { maxWords: 4 }))
    .filter((p) => p.split(/\s+/).length >= 2);

  if (parts.length < 3) return null;

  const events = parts.slice(0, 5).map((lbl, idx, arr) => {
    const isFirst = idx === 0;
    const isLast = idx === arr.length - 1;
    const isTwist = !isFirst && !isLast && /(broke|fail|crash|drift|twist|sudden|surprise|bozul|ters|kriz)/i.test(lbl);
    return {
      label: lbl,
      kind: isFirst ? 'cause' : isLast ? 'effect' : isTwist ? 'twist' : 'step',
      icon: isFirst ? 'zap' : isLast ? 'target' : isTwist ? 'alert' : 'layers',
      at: pickCueWordFromText(lbl),
    };
  });

  return {
    kicker: 'CAUSAL CHAIN',
    title: truncateAtWordBoundary(toTitlePhrase(clean, 4) || 'DOMINO EFFECT', 38, { maxWords: 4 }),
    events,
  };
}

function buildForkPathForSentence(text) {
  const clean = normalizeEditorialText(text);
  const rawOptions = clean
    .split(/\b(?:or|versus|vs\.?|instead of|rather than|ya da|veya|yerine)\b/i)
    .map((p) => truncateAtWordBoundary(p, 34, { maxWords: 5 }))
    .filter((p) => p.split(/\s+/).length >= 2);

  if (rawOptions.length < 2) return null;

  const branches = rawOptions.slice(0, 3).map((opt, idx, arr) => {
    const isChosen = idx === arr.length - 1;
    return {
      label: opt,
      fate: isChosen ? 'chosen' : 'dead_end',
      note: isChosen ? 'Path taken' : 'Rejected option',
      icon: isChosen ? 'rocket' : 'x',
      at: pickCueWordFromText(opt),
    };
  });

  return {
    question: truncateAtWordBoundary(toTitlePhrase(clean, 5) || 'Which path works?', 44, { maxWords: 7 }),
    branches,
  };
}

/**
 * V4.2 Clean Canvas Grounded Evidence Board Builder (locale-aware TR/EN, zero English leakage, zero artificial top kicker).
 */
export function buildGroundedEvidenceBoard(text, lang = null) {
  const clean = normalizeEditorialText(text);
  const isTr =
    lang === 'tr' ||
    (lang !== 'en' && /[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|bu|için|ama|ile|değil|olan|banka|hesap|sistem|kanıt)\b/iu.test(clean));
  const rawParts = clean
    .split(/[,;:—–]|\b(?:and|plus|linked to|connected to|tied to|ve|ama|fakat|bağlı|üzerinden)\b/iu)
    .map((p) => cleanMidSentenceFragment(p, { lang: isTr ? 'tr' : 'en', maxWords: 4, maxChars: 30 }))
    .filter((p) => p && p.split(/\s+/).length >= 2 && !(isTr && isTruncatedTurkishClause(p)));

  // Deduplicate conceptual multi-word clauses (NEVER fall back to single-word sentence echoes!)
  const distinctParts = [];
  const seenKeys = new Set();
  for (const part of rawParts) {
    const key = part.toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü0-9]+/gi, ' ').trim();
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    distinctParts.push(part);
  }

  // If a rich >=7-word single-clause sentence has <2 comma/conjunction splits, slice cleanly into 2-3 distinct multi-word conceptual chunks (never single words!)
  if (distinctParts.length < 2) {
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length >= 7) {
      const splitCount = words.length >= 11 ? 3 : 2;
      const chunkSize = Math.ceil(words.length / splitCount);
      distinctParts.length = 0;
      seenKeys.clear();
      for (let i = 0; i < words.length; i += chunkSize) {
        const sliceTxt = cleanMidSentenceFragment(words.slice(i, i + chunkSize).join(' '), {
          lang: isTr ? 'tr' : 'en',
          maxWords: 4,
          maxChars: 30,
        });
        const key = sliceTxt.toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü0-9]+/gi, ' ').trim();
        if (sliceTxt && sliceTxt.split(/\s+/).length >= 2 && !(isTr && isTruncatedTurkishClause(sliceTxt)) && !seenKeys.has(key)) {
          seenKeys.add(key);
          distinctParts.push(sliceTxt);
        }
      }
    }
  }

  const hasMystery = /\b(unknown|missing|mystery|who|unexplained|hidden|gizem|bilinmeyen|kayıp|meçhul)\b/iu.test(clean);
  if (distinctParts.length === 2 && hasMystery) {
    distinctParts.push(isTr ? 'Eksik Halka' : 'Missing Link');
  }

  // Require >= 2 genuine distinct conceptual clues; otherwise return empty nodes so validator rejects cleanly!
  if (distinctParts.length < 2) {
    return {
      kicker: '',
      title: truncateAtWordBoundary(
        toTitlePhrase(clean, 4) || (isTr ? 'BAĞLANTI AĞI' : 'CONNECTING THE CLUES'),
        38,
        { maxWords: 4 }
      ),
      nodes: [],
      links: [],
    };
  }

  const icons = ['file_text', 'search', hasMystery ? 'alert' : 'globe'];
  const nodes = distinctParts.slice(0, 3).map((label, idx) => ({
    id: `n${idx + 1}`,
    label,
    note: idx === 2 && hasMystery ? (isTr ? 'Açıklanmayan boşluk' : 'Unexplained gap') : '',
    icon: icons[idx] || 'globe',
    unknown: idx === 2 && hasMystery,
    at: pickCueWordFromText(label || clean),
  }));

  const links = [];
  if (nodes.length >= 2) {
    links.push({ from: 'n1', to: 'n2', label: isTr ? 'bağlı' : 'linked', at: '' });
  }
  if (nodes.length >= 3) {
    links.push({
      from: 'n2',
      to: 'n3',
      label: hasMystery ? (isTr ? 'işaret ?' : 'points to ?') : (isTr ? 'doğrular' : 'confirms'),
      at: '',
    });
  }

  const rawTitle = toTitlePhrase(clean, 4) || (isTr ? 'BAĞLANTI AĞI' : 'CONNECTING THE CLUES');
  const safeTitle =
    isTr && isTruncatedTurkishClause(rawTitle)
      ? (isTr ? 'BAĞLANTI AĞI' : 'CONNECTING THE CLUES')
      : truncateAtWordBoundary(rawTitle, 38, { maxWords: 4 });

  return {
    kicker: '',
    title: safeTitle,
    nodes,
    links,
  };
}

function buildEvidenceBoardForSentence(text, lang = null) {
  return buildGroundedEvidenceBoard(text, lang);
}

function buildSystemMapForSentence(text) {
  const clean = normalizeEditorialText(text);
  const hasFail = /\b(fail|fails|crash|bottleneck|broke|timeout|stall|hata|çök|tıkandı)\b/i.test(clean);
  const nodes = [
    { id: 'client', label: /\b(browser|ui|user|frontend|client)\b/i.test(clean) ? 'Browser Client' : 'Input Source', role: 'client', icon: 'globe' },
    { id: 'service', label: /\b(worker|server|api|engine|director|pipeline)\b/i.test(clean) ? 'Core Engine' : 'API Service', role: 'service', icon: 'cpu' },
    { id: 'data', label: /\b(whisper|gemini|groq|stripe|external)\b/i.test(clean) ? 'External API' : 'Data Store', role: /\b(whisper|gemini|groq|stripe|external)\b/i.test(clean) ? 'external' : 'data', icon: /\b(whisper|gemini|groq|stripe|external)\b/i.test(clean) ? 'zap' : 'database' },
  ];
  return {
    kicker: 'SYSTEM ARCHITECTURE',
    title: truncateAtWordBoundary(toTitlePhrase(clean, 4) || (/[çğıöşüÇĞİÖŞÜ]/.test(clean) ? 'VERİ AKIŞI' : 'DATA FLOW'), 38, { maxWords: 4 }),
    nodes,
    flows: [
      { from: 'client', to: 'service', label: 'request', at: pickCueWordFromText(clean) },
      { from: 'service', to: 'data', label: hasFail ? 'timeout' : 'sync', at: '' },
    ],
    failureId: hasFail ? 'data' : '',
  };
}

function buildLayerPeelForSentence(text) {
  const clean = normalizeEditorialText(text);
  const halves = clean
    .split(/\b(?:underneath|beneath|under the hood|behind the scenes|in reality|actually|but really|ama aslında|altında|perde arkasında)\b[:,]?\s*/i)
    .map((s) => normalizeEditorialText(s))
    .filter(Boolean);
  const surface = truncateAtWordBoundary(halves[0] || clean, 38, { maxWords: 5 });
  const coreText = truncateAtWordBoundary(halves[1] || 'The real mechanism underneath', 38, { maxWords: 5 });
  return {
    kicker: 'BENEATH THE SURFACE',
    layers: [
      { label: 'Surface Appearance', note: surface, icon: 'sparkles', at: pickCueWordFromText(surface) },
      { label: 'Hidden Wrapper', note: 'What looks automated at first glance', icon: 'layers', at: '' },
    ],
    core: {
      label: coreText,
      note: 'What actually drives the result',
      icon: 'cpu',
    },
  };
}

function buildLoopCycleForSentence(text) {
  const clean = normalizeEditorialText(text);
  const parts = clean
    .split(/[,;:—–]|\b(?:then|which|feeds|compounds|back into|sonra|tekrar|döngü)\b/i)
    .map((p) => truncateAtWordBoundary(p, 26, { maxWords: 4 }))
    .filter((p) => p.split(/\s+/).length >= 2);
  const nodes = [
    { label: parts[0] || 'Trigger Action', icon: 'zap', at: pickCueWordFromText(parts[0] || clean) },
    { label: parts[1] || 'Visible Output', icon: 'trending_up', at: pickCueWordFromText(parts[1] || clean) },
    { label: parts[2] || 'Feedback Signal', icon: 'sparkles', at: pickCueWordFromText(parts[2] || clean) },
    { label: parts[3] || 'Compounds Again', icon: 'rocket', at: '' },
  ].slice(0, parts.length >= 4 ? 4 : 3);
  return {
    kicker: 'FEEDBACK LOOP',
    title: truncateAtWordBoundary(toTitlePhrase(clean, 4) || 'COMPOUNDING CYCLE', 38, { maxWords: 4 }),
    centerLabel: 'CYCLE',
    nodes,
    amplifyIndex: nodes.length - 1,
  };
}

function buildBeforeAfterWipeForSentence(text) {
  const clean = normalizeEditorialText(text);
  const halves = clean
    .split(/\b(?:now|today|after|became|turned into|artık|şimdi|sonra)\b[:,]?\s*/i)
    .map((s) => normalizeEditorialText(s))
    .filter(Boolean);
  const beforePart = truncateAtWordBoundary(halves[0] || clean, 46, { maxWords: 7 });
  const afterPart = truncateAtWordBoundary(halves[1] || 'Fast automated workflow', 46, { maxWords: 7 });
  return {
    kicker: 'TRANSFORMATION',
    before: {
      label: 'BEFORE',
      detail: beforePart,
      icon: 'clock',
      points: ['Slow manual process', 'Fragile output'],
    },
    after: {
      label: 'AFTER',
      detail: afterPart,
      icon: 'rocket',
      points: ['Fast & repeatable', 'Zero drift'],
    },
    wipeAt: halves.length >= 2 ? pickCueWordFromText(halves[1]) : 'now',
  };
}

export function classifySceneFamily(
  scene,
  localEval,
  { prevFamily = null, density = 'full', tone = 'documentary', illustrativeMix = 'balanced' } = {}
) {
  const text = normalizeEditorialText(scene?.scriptExcerpt || '');
  const safeDensity = normalizeDensity(density);
  const safeTone = tone === 'story' || tone === 'investigative' ? tone : 'documentary';
  const safeMix = normalizeIllustrativeMix(illustrativeMix, safeTone);
  const metrics = localEval?.metrics || [];
  const hasRealTech = /\b(code|script|api|npm|ffmpeg|playwright|json|bug|console|terminal|server|database|worker|python|css|html|kod|sunucu|mimari)\b/i.test(text);
  const customMatch = pickCustomSceneForText(text, { tone: safeTone });
  const scores = {
    editorial: safeTone === 'story' ? 80 : 62,
    data: 0,
    flow_decision: 0,
    evidence_ui: 0,
    claim_contrast: 0,
    systems: 0,
    illustrative: 0,
    visual_slot: safeDensity === 'full' ? -999 : 48,
  };

  if (customMatch && safeMix !== 'infographic') {
    if (safeMix === 'story_heavy') {
      scores.illustrative = customMatch.hit ? 108 : safeTone === 'story' ? 92 : 68;
    } else if (safeMix === 'balanced') {
      scores.illustrative = customMatch.hit ? 95 : 0;
    }
  } else if (customMatch && customMatch.hit && safeMix === 'infographic') {
    scores.illustrative = 66;
  }

  // Strengthened claim_contrast (claim_autopsy + before_after_wipe + versus_split)
  if (/\b(claim|claims|promise|promises|supposedly|myth|debunk|autopsy|unverified|fact.?check|truth is|actually false|overnight|in \d+ days|iddia|gerçek mi|yalan|sözde|çürüt)\b/i.test(text)) {
    scores.claim_contrast += 102;
  }
  if (/\b(used to|before.*now|hours.*minutes|minutes.*seconds|formerly|transformed into|önceden.*şimdi|eskiden.*artık)\b/i.test(text)) {
    scores.claim_contrast += 96;
  }
  if (/\b(versus|vs\.?|instead of|rather than|compared to|old way|new way|yerine|karşısında)\b/i.test(text)) {
    scores.claim_contrast += 84;
  }

  // New systems family (system_map, layer_peel, loop_cycle)
  if (/\b(architecture|server|worker|client|database|endpoint|request|data flow|microservice|bottleneck|timeout|mimari|veri akışı|sunucu)\b/i.test(text)) {
    scores.systems += 96;
  }
  if (/\b(on the surface|underneath|beneath|under the hood|behind the scenes|layers|peel back|looks like.*actually|yüzeyde|altında|katman|perde arkası)\b/i.test(text)) {
    scores.systems += 98;
  }
  if (/\b(loop|cycle|feedback|compounds|compounding|spiral|every time|feeds back|repeats|döngü|sarmal|geri besleme|her seferinde)\b/i.test(text)) {
    scores.systems += 98;
  }

  // evidence_ui (document_forensics, chat_thread, evidence_board, code_window, browser_card, social_toast)
  if (/\b(clues|evidence|connected|linked|mystery|unknown|investigation|pieces|suspect|ipucu|kanıt|bağlantı|gizem|bilinmeyen)\b/i.test(text)) {
    scores.evidence_ui += 96;
  }
  if (/\b(terms of service|fine print|clause|policy|contract|system log|error log|email|memo|official report|document|belge|sözleşme|madde|kayıt)\b/i.test(text)) {
    scores.evidence_ui += 94;
  }
  if (/\b(chatgpt|claude|gemini|prompt|prompted|chatbot|ai replied|ai said|asked ai|llm told|yapay zeka|sohbet)\b/i.test(text)) {
    scores.evidence_ui += 92;
  }
  if (/\b(code|script|api|npm|ffmpeg|playwright|json|bug|console|terminal|server\.js|function|kod|komut)\b/i.test(text)) {
    scores.evidence_ui += 86;
  }
  if (/\b(stripe|notification|alert|views|likes|followers|x\.com|localhost|url|website|bildirim|fiş)\b/i.test(text)) {
    scores.evidence_ui += 82;
  }

  // flow_decision
  if (/\b(because|led to|triggered|caused|domino|chain reaction|resulted in|which forced|sonucunda|tetikledi|zincirleme)\b/i.test(text)) {
    scores.flow_decision += 92;
  }
  if (/\b(option|options|choice|choose|decide|decision|either|fork|dead end|two paths|seçenek|karar|iki yol)\b/i.test(text)) {
    scores.flow_decision += 90;
  }
  if (/\b(rules|rule|step|workflow|pipeline|timeline|20\d{2}|kurallar|aşama|zaman)\b/i.test(text)) {
    scores.flow_decision += 80;
  }

  // data (gated on real numbers or risk score)
  if (metrics.length > 0) {
    scores.data += 88 + Math.min(10, metrics.length * 4);
  } else if (/\b(risk|odds|probability|difficulty|score|out of 100|riskli|olasılık|skor)\b/i.test(text)) {
    scores.data += 82;
  }

  if (safeTone === 'story') {
    if (!hasRealTech) {
      scores.systems -= 35;
      scores.evidence_ui -= 35;
    }
    scores.editorial += 14;
  } else if (safeTone === 'investigative') {
    if (scores.claim_contrast > 0) scores.claim_contrast += 18;
    if (scores.evidence_ui > 0) scores.evidence_ui += 18;
    if (scores.systems > 0) scores.systems += 12;
  }

  if (prevFamily && scores[prevFamily] > 0 && prevFamily !== 'editorial') {
    scores[prevFamily] -= 16;
  }

  const ordered = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const chosenFamily = ordered[0][0];
  let candidates = [...(TEMPLATE_FAMILIES[chosenFamily] || TEMPLATE_FAMILIES.editorial)];

  if (safeTone === 'story' && !hasRealTech) {
    candidates = candidates.filter((t) => !STORY_TECHNICAL_TEMPLATES.has(t));
    if (candidates.length === 0) candidates = ['kinetic_beat', 'quote_card', 'headline_card'];
  }

  if (chosenFamily === 'data' && metrics.length === 0) {
    candidates = safeTone === 'story' ? ['kinetic_beat', 'quote_card'] : ['spectrum_gauge', 'kinetic_beat'];
  }
  if (chosenFamily !== 'editorial' && chosenFamily !== 'visual_slot' && !candidates.includes('kinetic_beat')) {
    candidates.push('kinetic_beat');
  }
  if (safeMix !== 'infographic' && customMatch?.hit && !candidates.includes('custom_scene')) {
    candidates.push('custom_scene');
  }

  return {
    family: chosenFamily,
    candidates,
    scores,
  };
}

function classifyChunkFamilies(
  chunkScenes,
  localEvals,
  { density = 'full', prevFamily = null, tone = 'documentary', illustrativeMix = 'balanced' } = {}
) {
  const assignments = [];
  let runningPrev = prevFamily;
  for (const sc of chunkScenes) {
    const ev = localEvals[sc.sceneIndex];
    const cls = classifySceneFamily(sc, ev, { prevFamily: runningPrev, density, tone, illustrativeMix });
    assignments.push({ sceneIndex: sc.sceneIndex, ...cls });
    runningPrev = cls.family;
  }
  return { assignments, lastFamily: runningPrev };
}

function evaluateSceneLocally(
  scene,
  availableLogos = [],
  { prevExcerpt = '', lang = 'en', tone = 'documentary', illustrativeMix = 'balanced' } = {}
) {
  const isTr = lang === 'tr';
  const text = normalizeEditorialText(scene.scriptExcerpt || '');
  const lower = text.toLocaleLowerCase('tr-TR');
  if (!text) {
    return {
      best: null,
      candidates: [],
      metrics: [],
      isHumorOrStory: true,
      placeholderReason: isTr ? 'Metinsiz aralık → CapCut B-Roll alanı' : 'Pause interval → CapCut B-roll slot',
      brollHint: generateBrollHint('', { lang }),
    };
  }

  const years = extractYearsFromSentence(text);
  const durationChallenge = extractDurationChallenge(text);
  const metrics = extractMetricsFromSentence(text);
  const prevMetrics = prevExcerpt ? extractMetricsFromSentence(prevExcerpt) : [];
  const brands = detectBrandsInSentence(text, availableLogos);
  const sentenceDanger = isDangerTone(text);
  const sentenceGoal = isGoalTone(text);

  const humorHits = countKeywordHits(lower, ['honestly', 'they are right', 'funny', 'crazy', 'ridiculous', 'şaka', 'komik', 'saçma']);
  const ruleListHits = countKeywordHits(lower, ['only one rule', 'one rule', 'rules', 'checklist', 'requirement', 'kural', 'kurallar']);
  const trendHits = countKeywordHits(lower, ['surge', 'crash', 'growth', 'skyrocket', 'drop', 'trend', 'chart', 'trajectory', 'climbed', 'yükseldi', 'düştü']);
  const riskScoreHits = countKeywordHits(lower, ['failure risk', 'odds', 'probability', 'difficulty', 'risk level', 'chance it fails', 'ihtimal', 'olasılık']);
  const webHits = countKeywordHits(lower, ['http', 'localhost', 'x.com', 'twitter', 'youtube', 'tiktok', 'instagram', 'website', 'dashboard', 'landing page', 'profile']);
  const toastHits = countKeywordHits(lower, ['notification', 'alert', 'message', 'email', 'inbox', 'stripe', 'payout', 'receipt', 'likes', 'views', 'bildirim', 'ödeme', 'fiş']);

  const humorPenalty = humorHits > 0 ? 14 * humorHits : 0;
  const candidates = [];

  // 1) stat_grid — >= 2 metrics with DIFFERENT unit types in THIS sentence
  const distinctUnitTypes = new Set(metrics.map((m) => m.unitType));
  if (metrics.length >= 2 && distinctUnitTypes.size >= 2) {
    const items = metrics.slice(0, 4).map((mt, idx) => ({
      label: shortenLabel(mt.badge && !UNIT_ONLY_LABELS.has(mt.badge.toLowerCase()) ? mt.badge : `STAT ${idx + 1}`, 3, 20),
      value: mt.toValue,
      prefix: mt.prefix || '',
      suffix: mt.suffix || '',
      decimals: mt.decimals ?? 0,
      highlight: idx === metrics.length - 1 || mt.toValue === 0,
    }));
    candidates.push({
      template: 'stat_grid',
      score: 94 - humorPenalty,
      metricKeys: metrics.map((m) => m.metricKey),
      aiReason: isTr ? 'Farklı birimdeki veriler → Çoklu Metrik Panosu' : 'Mixed-unit stats → Stat Grid selected',
      props: { title: pickCategoryTag(text), items, accentStyle: 'hand_circle' },
    });
  }

  // 2) progress_meter — ONLY when THIS sentence mentions fund/goal + real currency target
  const hasFundOrGoal = /(fund|budget|goal|target|progress|bütçe|hedef|fon)/i.test(lower);
  const currMetric = metrics.find((m) => m.unitType === 'currency');
  const prevCurrGoal = prevMetrics.find((m) => m.unitType === 'currency' && m.toValue >= 100);
  if (hasFundOrGoal && (currMetric || prevCurrGoal)) {
    const targetMetric = metrics.find((m) => m.unitType === 'currency' && m.toValue > 0) || (currMetric?.toValue === 0 ? prevCurrGoal : null);
    if (targetMetric) {
      const isZeroNow = currMetric?.toValue === 0 || /\b(still at zero|from scratch|at zero|sıfır)\b/i.test(lower);
      const targetAmt = targetMetric.toValue;
      const currentAmt = isZeroNow ? 0 : Math.min(targetAmt, currMetric?.toValue || 0);
      const isTlMetric = Boolean(targetMetric.suffix && /tl|lira|₺/i.test(targetMetric.suffix)) || (isTr && /\b(tl|lira)\b|₺/iu.test(text));
      candidates.push({
        template: 'progress_meter',
        score: 88 - humorPenalty,
        metricKeys: [targetMetric.metricKey],
        aiReason: isTr ? 'Hedef ilerleme takibi → İlerleme Çubuğu' : 'Goal tracking → Progress Meter selected',
        props: {
          title: isTr ? 'İŞLEM TUTARI' : 'TARGET PROGRESS',
          current: currentAmt,
          target: targetAmt,
          prefix: isTlMetric ? '' : (targetMetric.prefix || (isTr ? '' : '$')),
          suffix: isTlMetric ? (targetMetric.suffix || ' TL') : (targetMetric.suffix || ''),
          subtitle: isZeroNow ? (isTr ? 'SIFIRDAN BAŞLIYOR' : 'STARTING AT ZERO') : '',
          milestones: [],
        },
      });
    }
  }

  // 3) versus_split — STRICTLY ONLY when explicit contrast pivot yields two clean phrases
  if (brands.length < 2) {
    const vsProps = buildStrictVersusSplitOrNull(text);
    if (vsProps) {
      candidates.push({
        template: 'versus_split',
        score: 84 - humorPenalty,
        metricKeys: [],
        aiReason: isTr ? 'Net yaklaşım kıyası → Konsept VS' : 'Explicit contrast → Versus Split selected',
        props: vsProps,
      });
    }
  }

  // 4) checklist_card — STRICTLY ONLY when explicit rule/list has >= 2 clean clauses
  if (ruleListHits > 0) {
    const chkProps = buildGroundedChecklistOrNull(text);
    if (chkProps) {
      candidates.push({
        template: 'checklist_card',
        score: 82 - humorPenalty,
        metricKeys: [],
        aiReason: isTr ? 'Kural / liste maddeleri → Kurallar Kartı' : 'Rule / list points → Checklist Card selected',
        props: chkProps,
      });
    }
  }

  // 5) process_flow — STRICTLY ONLY when sentence contains >= 3 real workflow clauses
  if (/\b(workflow|pipeline|process|first|then|finally|step|akış|adım)\b/i.test(lower)) {
    const pfProps = buildStrictProcessFlowOrNull(text);
    if (pfProps) {
      candidates.push({
        template: 'process_flow',
        score: 80 - humorPenalty,
        metricKeys: [],
        aiReason: isTr ? 'Adım adım iş akışı → Akış Diyagramı' : 'Multi-step workflow → Process Flow selected',
        props: pfProps,
      });
    }
  }

  // 6) spectrum_gauge — STRICTLY ONLY when explicit risk/odds/percentage score is mentioned
  if (riskScoreHits > 0) {
    const pct = metrics.find((m) => m.unitType === 'percent');
    const val = pct ? Math.max(0, Math.min(100, Math.round(pct.toValue))) : sentenceDanger ? 80 : 65;
    candidates.push({
      template: 'spectrum_gauge',
      score: 79 - humorPenalty,
      metricKeys: pct ? [pct.metricKey] : [],
      aiReason: isTr ? 'Risk / olasılık vurgusu → Risk Ölçeği' : 'Explicit risk/odds beat → Spectrum Gauge selected',
      props: {
        title: 'RISK LEVEL',
        leftLabel: 'LOW',
        rightLabel: 'HIGH',
        value: val,
        valueDisplay: pct ? `${pct.toValue}%` : val >= 70 ? 'HIGH RISK' : 'MODERATE',
        zone: val >= 67 ? 'high' : val >= 34 ? 'mid' : 'low',
      },
    });
  }

  // 7) timeline_strip — Real calendar years or explicit duration challenge
  if (years.length > 0) {
    const peakYear = years[years.length - 1];
    const primaryMetric = metrics[0];
    const endVariant = sentenceDanger ? 'danger' : sentenceGoal ? 'goal' : 'neutral';
    const steps =
      years.length >= 2
        ? years.slice(0, 4).map((yr, idx) => ({
            date: String(yr),
            label: idx === years.length - 1 && primaryMetric ? primaryMetric.shortLabel : idx === 0 ? 'START' : 'SHIFT',
            detail: idx === years.length - 1 ? (endVariant === 'danger' ? 'ALERT' : 'NOW') : '',
            active: idx === years.length - 1,
          }))
        : [
            { date: String(peakYear - 2), label: 'BEFORE', detail: '', active: false },
            { date: String(peakYear), label: primaryMetric ? primaryMetric.shortLabel : 'FOCUS', detail: endVariant === 'danger' ? 'ALERT' : 'MILESTONE', active: true },
          ];
    candidates.push({
      template: 'timeline_strip',
      score: 84 + (years.length >= 2 ? 10 : 0) - humorPenalty,
      metricKeys: primaryMetric ? [primaryMetric.metricKey] : [],
      aiReason: isTr ? 'Kronolojik yıl akışı → Zaman Çizelgesi' : 'Chronological progression → Timeline Strip selected',
      props: { kicker: 'TIMELINE', title: `${steps[0].date} — ${steps[steps.length - 1].date}`, endVariant, steps },
    });
  } else if (durationChallenge) {
    const { count, unitLabel, pluralEn } = durationChallenge;
    const mid = Math.max(2, Math.round(count / 2));
    const endVariant = sentenceDanger ? 'danger' : 'goal';
    candidates.push({
      template: 'timeline_strip',
      score: 84 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'Zaman planı → Zaman Çizelgesi' : 'Challenge timeline → Timeline Strip selected',
      props: {
        kicker: 'ROADMAP',
        title: `${count}-${unitLabel} TIMELINE`,
        endVariant,
        steps: [
          { date: `${unitLabel} 1`, label: 'START', detail: 'Launch', active: false },
          { date: `${unitLabel} ${mid}`, label: 'MIDPOINT', detail: 'Iterate', active: false },
          { date: `${unitLabel} ${count}`, label: `${count} ${pluralEn}`, detail: 'Target', active: true },
        ],
      },
    });
  }

  // 8) rolling_counter — Clean single hero metric with Lucide icon (NEVER car icon!)
  if (metrics.length > 0) {
    const topM = metrics[0];
    const iconChoice = pickRollingCounterIcon(topM, text);
    candidates.push({
      template: 'rolling_counter',
      score: (topM.kind === 'currency' || topM.toValue >= 1000 ? 83 : 73) - humorPenalty,
      metricKeys: [topM.metricKey],
      aiReason: isTr ? `Sayısal veri (${topM.shortLabel}) → Sayaç` : `Hero metric (${topM.shortLabel}) → Rolling Counter selected`,
      props: {
        fromValue: 0,
        toValue: topM.toValue,
        prefix: topM.prefix || '',
        suffix: topM.suffix || '',
        decimals: topM.decimals ?? 0,
        topBadge: topM.badge && !UNIT_ONLY_LABELS.has(topM.badge.toLowerCase()) ? topM.badge : pickCategoryTag(text),
        accentColor: sentenceDanger ? '#D93829' : '#E5A93C',
        icon: iconChoice,
        roughEmphasis: { type: 'circle', color: sentenceDanger ? '#D93829' : '#E5A93C' },
      },
    });
  }

  // 9) brand_vs — Strictly >= 2 distinct brands
  if (brands.length >= 2) {
    const b1 = brands[0];
    const b2 = brands[1];
    candidates.push({
      template: 'brand_vs',
      score: 82 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? `${b1.display} vs ${b2.display} → Marka VS` : `${b1.display} vs ${b2.display} → Brand VS selected`,
      props: {
        title: `${b1.display} VS ${b2.display}`,
        left: { logo: b1.hasLogo ? b1.key : '', brand: b1.display, metricLabel: '', metricValue: '', barPercent: '', color: '#D93829' },
        right: { logo: b2.hasLogo ? b2.key : '', brand: b2.display, metricLabel: '', metricValue: '', barPercent: '', color: '#E5A93C' },
      },
    });
  }

  // 10) bar_chart — Strictly >= 2 comparable same-unit numbers with REAL semantic labels (NEVER "USD"!)
  const sameUnitGroups = new Map();
  for (const mt of metrics) {
    const list = sameUnitGroups.get(mt.unitType) || [];
    list.push(mt);
    sameUnitGroups.set(mt.unitType, list);
  }
  const comparableGroup = Array.from(sameUnitGroups.values()).find((g) => g.length >= 2) || null;
  if (comparableGroup) {
    const defaultPairLabels = isTr
      ? ['ÖNCE', 'SONRA', 'AŞAMA 3', 'AŞAMA 4']
      : ['BEFORE', 'AFTER', 'PHASE 3', 'PHASE 4'];
    const items = comparableGroup.slice(0, 4).map((mt, i) => {
      const candidateLbl = brands[i]?.display || (mt.badge && !UNIT_ONLY_LABELS.has(mt.badge.toLowerCase()) ? mt.badge : '');
      const cleanLbl = candidateLbl || defaultPairLabels[i] || (isTr ? `KALEM ${i + 1}` : `OPTION ${i + 1}`);
      return {
        label: shortenLabel(cleanLbl, 2, 18),
        value: mt.toValue,
        highlight: i === comparableGroup.length - 1,
      };
    });
    // Ensure distinct X-axis bar labels (never two identical labels)
    if (items.length >= 2 && items[0].label === items[1].label) {
      items[0].label = isTr ? 'ÖNCE' : 'BEFORE';
      items[1].label = isTr ? 'SONRA' : 'AFTER';
    }
    candidates.push({
      template: 'bar_chart',
      score: 80 - humorPenalty,
      metricKeys: comparableGroup.map((m) => m.metricKey),
      aiReason: isTr ? 'Aynı birimde kıyaslanabilir veriler → Çubuk Grafik' : 'Comparable same-unit data → Bar Chart selected',
      props: {
        kicker: '',
        title: isTr ? 'VERİ ANALİZİ' : 'DATA BREAKDOWN',
        unit: comparableGroup[0].prefix || comparableGroup[0].suffix || '',
        orientation: 'vertical',
        prefix: comparableGroup[0].prefix || '',
        suffix: comparableGroup[0].suffix || '',
        decimals: comparableGroup.every((x) => Number.isInteger(x.toValue)) ? 0 : 1,
        items,
        bars: items,
        roughEmphasis: { type: 'circle', color: '#D93829' },
      },
    });
  }

  // 11) line_chart — Strictly >= 2 comparable numbers + explicit trend words
  if (trendHits > 0 && comparableGroup && comparableGroup.length >= 2) {
    const pts = comparableGroup.slice(0, 6).map((mt, idx, arr) => ({
      label:
        idx === 0
          ? isTr
            ? 'BAŞLANGIÇ'
            : 'START'
          : idx === arr.length - 1
            ? isTr
              ? 'ŞİMDİ'
              : 'NOW'
            : isTr
              ? `ADIM ${idx + 1}`
              : `STEP ${idx + 1}`,
      value: mt.toValue,
    }));
    candidates.push({
      template: 'line_chart',
      score: 81 - humorPenalty,
      metricKeys: comparableGroup.map((m) => m.metricKey),
      aiReason: isTr ? 'Gerçek verili trend → Çizgi Grafik' : 'Grounded numeric trend → Line Chart selected',
      props: {
        kicker: '',
        title: 'TRAJECTORY',
        unit: comparableGroup[0].prefix || comparableGroup[0].suffix || '',
        prefix: comparableGroup[0].prefix || '',
        suffix: comparableGroup[0].suffix || '',
        points: pts,
        highlightIndex: pts.length - 1,
        annotation: comparableGroup[comparableGroup.length - 1].shortLabel,
      },
    });
  }

  // 12) code_window — STRICTLY ONLY when realistic code/CLI/JSON can be constructed (NEVER `const step1 =`)
  const codeProps = buildRealisticCodeWindowOrNull(text);
  if (codeProps) {
    candidates.push({
      template: 'code_window',
      score: 83 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'Teknik kod / terminal anlatımı → Kod Penceresi' : 'Real technical/code beat → Code Window selected',
      props: codeProps,
    });
  }

  // 13) browser_card — Web/URL/platform
  if (webHits > 0) {
    candidates.push({
      template: 'browser_card',
      score: 81 - humorPenalty,
      metricKeys: metrics.map((m) => m.metricKey),
      aiReason: isTr ? 'Web / platform içeriği → Tarayıcı Kartı' : 'Web / platform moment → Browser Card selected',
      props: buildGroundedBrowserCard(text),
    });
  }

  // 14) social_toast — Notifications/receipts/social engagement (high priority when an incoming phone/SMS notification drops!)
  const isExplicitNotificationBeat =
    /(ekrana\s+o?\s*bildirim|bildirim\s+düş|adres\s+eksik.*iade|kargonuz\s+iade|notification\s+pops|alert\s+drops)/iu.test(text);
  if (toastHits > 0 || isExplicitNotificationBeat) {
    candidates.push({
      template: 'social_toast',
      score: (isExplicitNotificationBeat ? 112 : 82) - humorPenalty,
      metricKeys: metrics.map((m) => m.metricKey),
      aiReason: isTr ? 'Bildirim / SMS anı → Gerçekçi OS Bildirim Kartı' : 'Notification / receipt beat → Realistic OS Notification Card',
      props: buildGroundedSocialToast(text),
    });
  }

  // 14b-14f) Phase 4A Channel-Core grounded candidates (strictly lexical-gated, NEVER chopping prose!)
  if (/\b(claim|claims|promise|promises|supposedly|myth|debunk|autopsy|unverified|fact.?check|truth is|in \d+ days|iddia|gerçek mi|sözde|çürüt)\b/i.test(text)) {
    candidates.push({
      template: 'claim_autopsy',
      score: 98 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'İddia sorgulama / test → İddia Otopsisi' : 'Claim verification beat → Claim Autopsy selected',
      props: buildClaimAutopsyForSentence(text),
    });
  }
  if (/\b(clues|evidence|connected|linked|mystery|unknown|investigation|pieces|suspect|ipucu|kanıt|bağlantı|gizem|bilinmeyen)\b/i.test(text)) {
    candidates.push({
      template: 'evidence_board',
      score: 96 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'İpucu / bağlantı ağı → Kanıt Panosu' : 'Investigation clue network → Evidence Board selected',
      props: buildEvidenceBoardForSentence(text),
    });
  }
  if (/\b(architecture|server|worker|client|database|endpoint|request|data flow|microservice|bottleneck|timeout|mimari|veri akışı|sunucu)\b/i.test(text)) {
    candidates.push({
      template: 'system_map',
      score: 96 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'Sistem mimarisi ve veri akışı → Sistem Haritası' : 'System architecture & flow → System Map selected',
      props: buildSystemMapForSentence(text),
    });
  }
  if (/\b(on the surface|underneath|beneath|under the hood|behind the scenes|layers|peel back|looks like.*actually|yüzeyde|altında|katman|perde arkası)\b/i.test(text)) {
    candidates.push({
      template: 'layer_peel',
      score: 97 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'Yüzey vs alt mekanizma → Katman Soyma' : 'Surface vs hidden mechanism → Layer Peel selected',
      props: buildLayerPeelForSentence(text),
    });
  }
  if (/\b(loop|cycle|feedback|compounds|compounding|spiral|every time|feeds back|repeats|döngü|sarmal|geri besleme|her seferinde)\b/i.test(text)) {
    candidates.push({
      template: 'loop_cycle',
      score: 97 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'Tekrarlayan geri besleme → Döngü Çarkı' : 'Compounding feedback cycle → Loop Cycle selected',
      props: buildLoopCycleForSentence(text),
    });
  }
  if (/\b(used to|before.*now|hours.*minutes|minutes.*seconds|formerly|transformed into|önceden.*şimdi|eskiden.*artık)\b/i.test(text)) {
    candidates.push({
      template: 'before_after_wipe',
      score: 96 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'Zamansal dönüşüm → Önce/Sonra Süpürme' : 'Temporal transformation → Before/After Wipe selected',
      props: buildBeforeAfterWipeForSentence(text),
    });
  }
  if (/\b(terms of service|fine print|clause|policy|contract|system log|error log|email|memo|official report|belge|sözleşme|madde)\b/i.test(text)) {
    candidates.push({
      template: 'document_forensics',
      score: 93 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'Belge / log inceleme → Belge Adli İnceleme' : 'Document / log inspection → Document Forensics selected',
      props: buildDocumentForensicsForSentence(text),
    });
  }
  if (/\b(chatgpt|claude|gemini|prompt|prompted|chatbot|ai replied|ai said|asked ai|llm told|yapay zeka.*sor|prompt)\b/i.test(text)) {
    candidates.push({
      template: 'chat_thread',
      score: 93 - humorPenalty,
      metricKeys: [],
      aiReason: isTr ? 'AI sohbet / prompt deneyi → Sohbet Akışı' : 'AI prompt exchange → Chat Thread selected',
      props: buildChatThreadForSentence(text),
    });
  }
  if (/\b(because|which led to|led to|triggered|caused|domino|chain reaction|resulted in|which forced|sonucunda|tetikledi|zincirleme)\b/i.test(text)) {
    const cc = buildCausalChainForSentence(text);
    if (cc) {
      candidates.push({
        template: 'causal_chain',
        score: 91 - humorPenalty,
        metricKeys: [],
        aiReason: isTr ? 'Sebep-sonuç domino zinciri → Sebep-Sonuç Zinciri' : 'Cause-and-effect domino → Causal Chain selected',
        props: cc,
      });
    }
  }
  if (/\b(option|options|choice|choose|decide|decision|either|fork|dead end|two paths|seçenek|karar|iki yol)\b/i.test(text)) {
    const fp = buildForkPathForSentence(text);
    if (fp) {
      candidates.push({
        template: 'fork_path',
        score: 91 - humorPenalty,
        metricKeys: [],
        aiReason: isTr ? 'Karar çatallanması → Karar Yolu' : 'Decision fork beat → Fork Path selected',
        props: fp,
      });
    }
  }

  // 15-18) Safe clean narrative cards (NEVER chop prose into fake charts/flows/code!)
  const safeMix = normalizeIllustrativeMix(illustrativeMix, tone);
  const customHit = pickCustomSceneForText(text, { lang, tone });
  if (customHit && (customHit.hit || safeMix === 'story_heavy')) {
    const baseScore =
      safeMix === 'story_heavy'
        ? customHit.hit
          ? 106
          : 88
        : safeMix === 'balanced'
          ? customHit.hit
            ? 92
            : 40
          : customHit.hit
            ? 68
            : 25;
    if (baseScore >= 65) {
      candidates.push({
        template: 'custom_scene',
        score: baseScore,
        metricKeys: [],
        aiReason: isTr
          ? `El çizimi illüstrasyon metaforu (${customHit.sceneId})`
          : `Hand-drawn illustrative scene (${customHit.sceneId})`,
        props: customHit.props,
      });
    }
  }

  candidates.push({
    template: 'kinetic_beat',
    score: 70,
    metricKeys: [],
    aiReason: isTr ? 'Vurucu anlatı → Kinetik Tipografi' : 'Punchy narrative beat → Kinetic Beat selected',
    props: buildGroundedKineticBeat(text),
  });
  candidates.push({
    template: 'quote_card',
    score: 66,
    metricKeys: [],
    aiReason: isTr ? 'Odak cümlesi → Alıntı Kartı' : 'Focused statement → Quote Card selected',
    props: buildGroundedQuoteCard(text),
  });
  candidates.push({
    template: 'callout_zoom',
    score: 62,
    metricKeys: [],
    aiReason: isTr ? 'Öne çıkan cümle → Büyüteç Alıntı' : 'Highlighted excerpt → Callout Zoom selected',
    props: buildCalloutZoomForSentence(text),
  });
  candidates.push({
    template: 'headline_card',
    score: 60,
    metricKeys: [],
    aiReason: isTr ? 'Özet başlık → Küpür Kartı' : 'Editorial summary → Headline Card selected',
    props: buildHeadlineCardForSentence(text),
  });

  // Apply soft Tone weighting (story vs investigative vs documentary)
  const hasRealTechTokens = /\b(code|script|api|npm|ffmpeg|playwright|json|bug|console|terminal|server|database|worker|python|css|html|kod|sunucu|mimari)\b/i.test(text);
  for (const cand of candidates) {
    if (tone === 'story') {
      if (STORY_PREFERRED_TEMPLATES.has(cand.template)) cand.score += 14;
      if (STORY_TECHNICAL_TEMPLATES.has(cand.template) && !hasRealTechTokens) cand.score -= 48;
    } else if (tone === 'investigative') {
      if (INVESTIGATIVE_PREFERRED_TEMPLATES.has(cand.template)) cand.score += 16;
    }
  }
  const filteredCandidates =
    tone === 'story' && !hasRealTechTokens
      ? candidates.filter((c) => !STORY_TECHNICAL_TEMPLATES.has(c.template))
      : candidates;

  filteredCandidates.sort((a, b) => b.score - a.score);
  return {
    best: filteredCandidates[0] || null,
    candidates: filteredCandidates,
    metrics,
    isHumorOrStory: humorHits > 0 || tone === 'story',
    placeholderReason: isTr ? 'Anlatım sahnesi → CapCut B-Roll alanı' : 'Storytelling beat → CapCut B-roll slot',
    brollHint: generateBrollHint(text, { lang }),
  };
}

// ============================================================================
// STRICT GROUNDING & FAKE-DATA VALIDATORS
// ============================================================================

function collectPropsNumericValues(template, props = {}) {
  const vals = [];
  if (template === 'rolling_counter') {
    const v = Number(props.toValue ?? props.endValue);
    if (Number.isFinite(v)) vals.push({ val: v, key: `${props.prefix === '$' || props.prefix === '€' ? 'currency' : props.suffix === '%' ? 'percent' : 'num'}:${v}` });
  } else if (template === 'progress_meter') {
    const t = Number(props.target);
    if (Number.isFinite(t)) vals.push({ val: t, key: `${props.prefix === '$' || props.prefix === '€' ? 'currency' : 'num'}:${t}` });
  } else if (template === 'stat_grid' && Array.isArray(props.items)) {
    for (const it of props.items) {
      const v = Number(it?.value);
      if (Number.isFinite(v)) vals.push({ val: v, key: `${it.prefix === '$' || it.prefix === '€' ? 'currency' : it.suffix === '%' ? 'percent' : 'num'}:${v}` });
    }
  } else if (template === 'bar_chart') {
    const list = Array.isArray(props.items) && props.items.length > 0 ? props.items : Array.isArray(props.bars) ? props.bars : [];
    for (const b of list) {
      const v = Number(b?.value);
      if (Number.isFinite(v)) vals.push({ val: v, key: `${(b.prefix ?? props.prefix ?? props.unit) === '$' ? 'currency' : (b.suffix ?? props.suffix ?? props.unit) === '%' ? 'percent' : 'num'}:${v}` });
    }
  } else if (template === 'line_chart' && Array.isArray(props.points)) {
    for (const pt of props.points) {
      const v = Number(pt?.value);
      if (Number.isFinite(v)) vals.push({ val: v, key: `num:${v}` });
    }
  }
  return vals;
}

function isSceneGroundedInContext(template, props, excerpt, prevExcerpt = '') {
  if (template === 'broll_placeholder') return { ok: true };
  const contextText = `${excerpt || ''} ${prevExcerpt || ''}`.trim();
  const selfMetrics = extractMetricsFromSentence(excerpt);
  const contextMetrics = extractMetricsFromSentence(contextText);
  const allowedNumbers = new Set(contextMetrics.map((m) => Number(m.toValue)));
  const rawDigits = contextText.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) || [];
  for (const d of rawDigits) {
    const n = Number(d.replace(/,/g, ''));
    if (Number.isFinite(n)) allowedNumbers.add(n);
  }
  if (/\b(zero|sıfır)\b/i.test(contextText)) allowedNumbers.add(0);

  if (['rolling_counter', 'progress_meter', 'stat_grid', 'bar_chart', 'line_chart'].includes(template)) {
    const shown = collectPropsNumericValues(template, props);
    if (shown.length === 0) return { ok: false, reason: 'Missing numeric data in scene context' };
    const matchedAny = shown.some((x) => allowedNumbers.has(x.val));
    const allAllowed = shown.every((x) => allowedNumbers.has(x.val));
    if (!matchedAny || ((template === 'rolling_counter' || template === 'bar_chart' || template === 'line_chart') && !allAllowed)) {
      return { ok: false, reason: 'Numeric metric not present in scene text (no fabricated numbers)' };
    }
    if (template === 'progress_meter' && selfMetrics.length === 0 && !/(goal|fund|target|budget|progress|zero|hedef|bütçe|fon|sıfır)/i.test(excerpt)) {
      return { ok: false, reason: 'Progress meter ungrounded in current sentence' };
    }
  }

  if (template === 'rolling_counter') {
    const hasLabel = Boolean(String(props?.subtitle || props?.label || props?.topBadge || '').trim());
    if (!hasLabel) {
      return { ok: false, reason: 'Unlabeled bare rolling_counter rejected (requires clear subtitle/label)' };
    }
  }

  // Reject fake `const step1 = "..."` code_window lines
  if (template === 'code_window') {
    const lines = Array.isArray(props?.codeLines) ? props.codeLines : [];
    const hasFakeStep = lines.some((l) => /^\s*const\s+step\d+\s*=/i.test(String(l || '')));
    if (hasFakeStep || lines.length < 2) {
      return { ok: false, reason: 'Fake generated code_window lines rejected' };
    }
  }

  return { ok: true };
}

function splitOverlongGraphicScenes(
  scenes,
  maxGraphicSec = 6.0,
  targetGraphicSec = 5.0,
  { lang = 'en', density = 'full' } = {}
) {
  if (normalizeDensity(density) === 'full') {
    return scenes.map((s, idx) => ({ ...s, id: s.id || `scene_${String(idx + 1).padStart(2, '0')}` }));
  }

  const isTr = lang === 'tr';
  const round3 = (n) => Number(n.toFixed(3));
  const out = [];
  const effectiveMax = density === 'high' ? Math.max(7.2, maxGraphicSec) : maxGraphicSec;

  for (const sc of scenes) {
    const dur = Number(sc.durationSec) || Number(sc.endSec) - Number(sc.startSec) || 0;
    if (sc.template !== 'broll_placeholder' && dur > effectiveMax && dur - targetGraphicSec >= 1.2) {
      const splitPoint = round3(Number(sc.startSec) + targetGraphicSec);
      const words = normalizeEditorialText(sc.scriptExcerpt || '').split(' ').filter(Boolean);
      const splitWordIdx = Math.max(1, Math.round(words.length * (targetGraphicSec / dur)));
      const headText = words.length > 3 ? words.slice(0, splitWordIdx).join(' ') : sc.scriptExcerpt || '';
      const tailText = words.length > 3 ? words.slice(splitWordIdx).join(' ') : sc.scriptExcerpt || '';

      out.push({ ...sc, endSec: splitPoint, durationSec: round3(splitPoint - Number(sc.startSec)), scriptExcerpt: headText });
      out.push({
        id: `${sc.id}_broll`,
        sceneIndex: sc.sceneIndex,
        startSec: splitPoint,
        endSec: round3(Number(sc.endSec)),
        durationSec: round3(Number(sc.endSec) - splitPoint),
        scriptExcerpt: tailText,
        template: 'broll_placeholder',
        props: {},
        aiReason: isTr ? 'Grafik 5 sn sonra B-Roll alanına devredildi' : 'Handed off to B-roll after 5s for pacing',
        brollHint: generateBrollHint(tailText, { lang }),
      });
    } else {
      out.push(sc);
    }
  }

  return out.map((s, idx) => ({ ...s, id: `scene_${String(idx + 1).padStart(2, '0')}` }));
}

/**
 * Sanitizes template props across all templates:
 * - Cleans punctuation spacing (` .` -> `.`)
 * - Strictly truncates at word boundaries (NO mid-word `...`)
 * - Removes legacy car icon (Lucide icons ONLY)
 * - Deduplicates triple-repeated headline_card/callout_zoom metadata
 * - Ensures bar_chart X-axis labels are real semantic names, never "USD"/"%"
 */
function sanitizeTemplateProps(tpl, rawProps, excerpt, { fullScript = '', localEval = null, tone = 'documentary', lang = 'en' } = {}) {
  let template = ALLOWED_TEMPLATES.has(tpl) ? tpl : 'broll_placeholder';
  let props = rawProps && typeof rawProps === 'object' ? { ...rawProps } : {};
  let overrideReason = '';
  const cleanExcerpt = normalizeEditorialText(excerpt);
  const isStoryTone = tone === 'story' || isEmotionalOrPersonalTone(cleanExcerpt);
  const isCorporateLabel = (s) => {
    const k = normalizeEditorialText(s).toLocaleLowerCase('tr-TR');
    return k && (CORPORATE_BANNED_ON_EMOTIONAL.has(k) || CORPORATE_BANNED_ON_EMOTIONAL.has(k.toLowerCase()));
  };

  // In story tone without real technical terms, downgrade technical templates to clean narrative cards
  if (tone === 'story' && STORY_TECHNICAL_TEMPLATES.has(template)) {
    const hasTech = /\b(code|script|api|npm|ffmpeg|playwright|json|bug|console|terminal|server|database|worker|python|css|html|kod|sunucu|mimari)\b/i.test(cleanExcerpt);
    if (!hasTech) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = lang === 'tr' ? 'Hikâye tonu → Kinetik Tipografi' : 'Story tone → Kinetic Beat';
    }
  }

  if (template === 'bar_chart' && hasMixedUnitsInBarChart(props)) {
    const statAlt = (localEval?.candidates || []).find((c) => c.template === 'stat_grid');
    if (statAlt) {
      template = 'stat_grid';
      props = { ...statAlt.props };
      overrideReason = 'Mixed units moved from bar chart to Stat Grid';
    } else {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Mixed units replaced with grounded Kinetic Beat';
    }
  }

  if (template === 'rolling_counter') {
    const toVal = Number(props.toValue ?? props.endValue ?? 0) || 0;
    props.toValue = toVal;
    props.fromValue = toVal === 0 ? 0 : Number(props.fromValue ?? props.startValue ?? 0) || 0;
    delete props.startValue;
    delete props.endValue;
    const rawIcon = String(props.icon || 'none').trim().toLowerCase();
    const isTrCurrency =
      (lang === 'tr' || /\b(tl|lira)\b|₺/iu.test(`${props.prefix || ''} ${props.suffix || ''} ${cleanExcerpt}`)) &&
      !/\$|\b(usd|dolar)\b/iu.test(`${props.prefix || ''} ${props.suffix || ''}`);
    // NEVER allow legacy red car icon, and NEVER emit "$" dollar icon on Turkish TL metrics!
    if (!rawIcon || rawIcon === 'none' || rawIcon === 'car' || rawIcon === 'car_alert') {
      props.icon = 'none';
    } else if (isTrCurrency && (rawIcon === 'dollar' || rawIcon === 'money')) {
      props.icon = 'wallet';
    } else {
      props.icon = sanitizeIconName(rawIcon, 'sparkles');
    }
    props.prefix = props.prefix || '';
    props.suffix = props.suffix || '';
    const rawTopBadge = truncateAtWordBoundary(props.topBadge || '', 26, { maxWords: 3 });
    props.topBadge = localizeDirectorBadge(rawTopBadge, lang);
    if (/^(19|20)\d{2}$/.test(props.topBadge)) {
      props.topBadge = sanitizeContextualDate(props.topBadge, cleanExcerpt, fullScript);
    }
    if (props.decimals === undefined || props.decimals === null || props.decimals === '') {
      props.decimals = Number.isInteger(toVal) ? 0 : 1;
    }
  } else if (template === 'headline_card') {
    const fb = buildHeadlineCardForSentence(cleanExcerpt);
    const rawSrc = truncateAtWordBoundary(props.source ?? fb.source, 28, { maxWords: 3 });
    props.source = isStoryTone && isCorporateLabel(rawSrc) ? '' : rawSrc || (isStoryTone ? '' : 'EDITORIAL NOTE');
    props.date = sanitizeContextualDate(props.date ?? fb.date, cleanExcerpt, fullScript);
    const rawBadge = truncateAtWordBoundary(props.badge ?? fb.badge, 20, { maxWords: 2 });
    props.badge = isStoryTone && isCorporateLabel(rawBadge) ? '' : rawBadge;
    // Prevent triple-repeated identical metadata across source / date / badge!
    const srcKey = props.source.toUpperCase();
    if (props.date && props.date.toUpperCase() === srcKey) props.date = '';
    if (props.badge && (props.badge.toUpperCase() === srcKey || (props.date && props.badge.toUpperCase() === props.date.toUpperCase()))) {
      props.badge = '';
    }
    props.headline = cleanMidSentenceFragment(props.headline || fb.headline, { lang, maxWords: 12, maxChars: 96 });
    const rawHl = truncateAtWordBoundary(props.highlightText || pickHighlightPhrase(props.headline, lang), 38, { maxWords: 4 });
    props.highlightText = formatLocaleNumberInText(sanitizeHighlightWord(rawHl, props.headline, lang), lang);
    if (props.badge) props.badge = formatLocaleNumberInText(props.badge, lang);
    if (props.source) props.source = formatLocaleNumberInText(props.source, lang);
  } else if (template === 'bar_chart') {
    const rawList = Array.isArray(props.items) && props.items.length > 0 ? props.items : Array.isArray(props.bars) ? props.bars : [];
    const fallbackNames = ['CURRENT', 'GOAL', 'PHASE 3', 'PHASE 4', 'ITEM 5', 'ITEM 6'];
    const normalizedBars = rawList.slice(0, 6).map((b, i) => {
      let lbl = truncateAtWordBoundary(b?.label || '', 22, { maxWords: 3 });
      // NEVER display unit ("USD", "%", "$") as X-axis bar label!
      if (!lbl || UNIT_ONLY_LABELS.has(lbl.toLowerCase())) {
        lbl = fallbackNames[i] || `OPTION ${i + 1}`;
      }
      return {
        label: lbl,
        value: Number(b?.value) || 0,
        highlight: Boolean(b?.highlight),
        ...(b?.prefix !== undefined ? { prefix: b.prefix } : {}),
        ...(b?.suffix !== undefined ? { suffix: b.suffix } : {}),
      };
    });
    if (normalizedBars.length >= 2 && normalizedBars[0].label.toUpperCase() === normalizedBars[1].label.toUpperCase()) {
      normalizedBars[0].label = 'BEFORE';
      normalizedBars[1].label = 'AFTER';
    }
    props.kicker = truncateAtWordBoundary(props.kicker || '', 26, { maxWords: 3 });
    props.title = truncateAtWordBoundary(props.title || 'DATA COMPARISON', 42, { maxWords: 5 });
    props.unit = shortenLabel(props.unit || '', 1, 10);
    props.orientation = String(props.orientation || 'vertical').toLowerCase() === 'horizontal' ? 'horizontal' : 'vertical';
    props.prefix = props.prefix || '';
    props.suffix = props.suffix ?? '';
    props.bars = normalizedBars;
    props.items = normalizedBars;
    if (props.decimals === undefined || props.decimals === null || props.decimals === '') {
      const allInts = normalizedBars.every((b) => Number.isInteger(Number(b.value) || 0));
      props.decimals = allInts ? 0 : 1;
    }
  } else if (template === 'timeline_strip') {
    let ev = String(props.endVariant || '').toLowerCase();
    if (!ALLOWED_END_VARIANTS.has(ev)) {
      ev = isDangerTone(cleanExcerpt) ? 'danger' : isGoalTone(cleanExcerpt) ? 'goal' : 'neutral';
    }
    if (ev === 'danger' && !isDangerTone(cleanExcerpt) && isGoalTone(cleanExcerpt)) ev = 'goal';
    props.endVariant = ev;
    props.kicker = truncateAtWordBoundary(props.kicker || '', 26, { maxWords: 3 });
    props.title = truncateAtWordBoundary(props.title || 'TIMELINE', 38, { maxWords: 5 });
    if (Array.isArray(props.steps) && props.steps.length >= 2) {
      props.steps = props.steps.slice(0, 5).map((st, idx) => ({
        date: truncateAtWordBoundary(st?.date || st?.year || `0${idx + 1}`, 16, { maxWords: 2 }),
        label: truncateAtWordBoundary(st?.label || st?.value || `STEP ${idx + 1}`, 22, { maxWords: 3 }),
        detail: truncateAtWordBoundary(st?.detail || '', 28, { maxWords: 4 }),
        active: Boolean(st?.active || st?.critical),
      }));
    } else if (Array.isArray(props.nodes) && props.nodes.length >= 2) {
      props.nodes = props.nodes.slice(0, 5).map((nd, idx) => ({
        year: truncateAtWordBoundary(nd?.year || `0${idx + 1}`, 16, { maxWords: 2 }),
        value: truncateAtWordBoundary(nd?.value || `STEP ${idx + 1}`, 22, { maxWords: 3 }),
        label: truncateAtWordBoundary(nd?.label || '', 28, { maxWords: 4 }),
        critical: Boolean(nd?.critical),
      }));
    }
  } else if (template === 'brand_vs') {
    for (const sideKey of ['left', 'right']) {
      if (props[sideKey] && typeof props[sideKey] === 'object') {
        const val = String(props[sideKey].metricValue || '').trim();
        const lbl = String(props[sideKey].metricLabel || '').trim();
        if (val === '#1' || val.toUpperCase() === 'AVG') props[sideKey].metricValue = '';
        if (lbl.toUpperCase() === 'FOCUS' || lbl.toUpperCase() === 'BENCHMARK') props[sideKey].metricLabel = '';
      }
    }
  } else if (template === 'stat_grid') {
    const rawItems = Array.isArray(props.items) ? props.items.slice(0, 4) : [];
    props.title = truncateAtWordBoundary(props.title || 'KEY METRICS', 36, { maxWords: 4 });
    if (rawItems.length >= 2) {
      props.items = rawItems.map((it, idx) => ({
        label: truncateAtWordBoundary(it.label || `STAT ${idx + 1}`, 24, { maxWords: 3 }),
        value: it.value ?? 0,
        prefix: it.prefix || '',
        suffix: it.suffix || '',
        decimals: it.decimals ?? (Number.isInteger(Number(it.value)) ? 0 : 1),
        highlight: Boolean(it.highlight),
      }));
    } else {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient stats -> switched to Kinetic Beat';
    }
  } else if (template === 'progress_meter') {
    const rawPmTitle = truncateAtWordBoundary(props.title || (lang === 'tr' ? 'HEDEF İLERLEME' : 'PROGRESS'), 36, { maxWords: 4 });
    props.title = localizeDirectorBadge(rawPmTitle, lang);
    props.current = Math.max(0, Number(props.current) || 0);
    props.target = Math.max(1, Number(props.target) || 100);
    const isTrTl = lang === 'tr' && (/\b(tl|lira)\b|₺/iu.test(cleanExcerpt) || /\btl\b/i.test(String(props.suffix || '')) || !/dolar|usd|\$/i.test(cleanExcerpt));
    if (isTrTl && (props.prefix === '$' || !props.prefix)) {
      props.prefix = '';
      props.suffix = props.suffix || (/\b(tl|lira)\b|₺/iu.test(cleanExcerpt) ? ' TL' : '');
    } else {
      props.prefix = props.prefix ?? '';
      props.suffix = props.suffix || '';
    }
    props.subtitle = localizeDirectorBadge(truncateAtWordBoundary(props.subtitle || '', 42, { maxWords: 5 }), lang);
  } else if (template === 'versus_split') {
    const leftPts = Array.isArray(props.left?.points)
      ? props.left.points.map((x) => truncateAtWordBoundary(x, 28, { maxWords: 4 })).filter(Boolean).slice(0, 3)
      : [];
    const rightPts = Array.isArray(props.right?.points)
      ? props.right.points.map((x) => truncateAtWordBoundary(x, 28, { maxWords: 4 })).filter(Boolean).slice(0, 3)
      : [];
    if (leftPts.length === 0 || rightPts.length === 0) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Incomplete contrast -> switched to Kinetic Beat';
    } else {
      const vsTitle = localizeDirectorBadge(truncateAtWordBoundary(props.title || (lang === 'tr' ? 'KARŞILAŞTIRMA' : 'COMPARISON'), 38, { maxWords: 5 }), lang);
      const lHead = localizeDirectorBadge(truncateAtWordBoundary(props.left?.heading || (lang === 'tr' ? 'SEÇENEK A' : 'OLD WAY'), 22, { maxWords: 3 }), lang);
      const rHead = localizeDirectorBadge(truncateAtWordBoundary(props.right?.heading || (lang === 'tr' ? 'SEÇENEK B' : 'NEW WAY'), 22, { maxWords: 3 }), lang);
      props.title = vsTitle;
      props.left = {
        heading: lHead,
        points: leftPts,
        tone: ['negative', 'neutral', 'positive'].includes(String(props.left?.tone || '').toLowerCase()) ? String(props.left.tone).toLowerCase() : 'negative',
      };
      props.right = {
        heading: rHead,
        points: rightPts,
        tone: ['negative', 'neutral', 'positive'].includes(String(props.right?.tone || '').toLowerCase()) ? String(props.right.tone).toLowerCase() : 'positive',
      };
    }
  } else if (template === 'checklist_card') {
    const items = Array.isArray(props.items) ? props.items.slice(0, 5) : [];
    const cleanItems = items
      .map((it) => ({
        text: truncateAtWordBoundary(it?.text || '', 34, { maxWords: 5 }),
        status: ['check', 'cross', 'pending'].includes(String(it?.status || '').toLowerCase()) ? String(it.status).toLowerCase() : 'check',
      }))
      .filter((it) => it.text);
    if (cleanItems.length < 2) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient checklist items -> switched to Kinetic Beat';
    } else {
      props.title = truncateAtWordBoundary(props.title || 'THE RULES', 36, { maxWords: 4 });
      props.subtitle = truncateAtWordBoundary(props.subtitle || '', 44, { maxWords: 5 });
      props.items = cleanItems;
    }
  } else if (template === 'process_flow') {
    const steps = Array.isArray(props.steps) ? props.steps.slice(0, 4) : [];
    const cleanSteps = steps
      .map((st) => ({
        label: truncateAtWordBoundary(st?.label || '', 18, { maxWords: 2 }),
        sublabel: truncateAtWordBoundary(st?.sublabel || '', 22, { maxWords: 3 }),
        highlight: Boolean(st?.highlight),
      }))
      .filter((st) => st.label);
    if (cleanSteps.length < 2) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient workflow steps -> switched to Kinetic Beat';
    } else {
      props.title = truncateAtWordBoundary(props.title || 'WORKFLOW', 36, { maxWords: 4 });
      props.steps = cleanSteps;
    }
  } else if (template === 'line_chart') {
    props.kicker = truncateAtWordBoundary(props.kicker || '', 26, { maxWords: 3 });
    props.title = truncateAtWordBoundary(props.title || 'TREND', 38, { maxWords: 4 });
    props.unit = shortenLabel(props.unit || '', 1, 10);
    props.prefix = props.prefix || '';
    props.suffix = props.suffix || '';
    const pts = Array.isArray(props.points) ? props.points.slice(0, 8) : [];
    if (pts.length >= 2) {
      props.points = pts.map((pt, i) => ({
        label: truncateAtWordBoundary(pt.label || `P${i + 1}`, 14, { maxWords: 2 }),
        value: Number(pt.value) || 0,
      }));
      const note = truncateAtWordBoundary(props.annotation || props.highlightLabel || '', 22, { maxWords: 3 });
      props.annotation = note;
      props.highlightLabel = note;
    } else {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient trend points -> switched to Kinetic Beat';
    }
  } else if (template === 'callout_zoom') {
    const fb = buildCalloutZoomForSentence(cleanExcerpt);
    const rawSrc = truncateAtWordBoundary(props.sourceLabel ?? (isStoryTone ? '' : fb.sourceLabel), 28, { maxWords: 3 });
    props.sourceLabel = isStoryTone && isCorporateLabel(rawSrc) ? '' : rawSrc;
    props.highlightQuote = cleanMidSentenceFragment(props.highlightQuote || fb.highlightQuote, { lang, maxWords: 14, maxChars: 118 });
    const rawCzHl = truncateAtWordBoundary(props.highlightWord || pickHighlightPhrase(props.highlightQuote, lang), 38, { maxWords: 4 });
    props.highlightWord = formatLocaleNumberInText(sanitizeHighlightWord(rawCzHl, props.highlightQuote, lang), lang);
    const rawNote = props.calloutNote ? sanitizeContextualDate(props.calloutNote, cleanExcerpt, fullScript) : '';
    props.calloutNote =
      rawNote &&
      rawNote.toUpperCase() !== props.sourceLabel.toUpperCase() &&
      !(isStoryTone && isCorporateLabel(rawNote))
        ? truncateAtWordBoundary(rawNote, 26, { maxWords: 3 })
        : '';
  } else if (template === 'quote_card') {
    const fb = buildGroundedQuoteCard(cleanExcerpt);
    const rawKicker = truncateAtWordBoundary(props.kicker ?? (isStoryTone ? '' : fb.kicker), 26, { maxWords: 3 });
    props.kicker = isStoryTone && isCorporateLabel(rawKicker) ? '' : rawKicker;
    props.quote = cleanMidSentenceFragment(props.quote || fb.quote, { lang, maxWords: 15, maxChars: 124 });
    const rawQhl = truncateAtWordBoundary(props.highlightWord || pickHighlightPhrase(props.quote, lang), 38, { maxWords: 4 });
    props.highlightWord = formatLocaleNumberInText(sanitizeHighlightWord(rawQhl, props.quote, lang), lang);
    const rawAttr = truncateAtWordBoundary(props.attribution || '', 28, { maxWords: 3 });
    const GENERIC_QUOTE_ATTRS = new Set(['yazar', 'author', 'temel ilke', 'core principle', 'anonim', 'anonymous', 'unknown', 'editör', 'editor', 'kaynak', 'source', 'not', 'note']);
    props.attribution =
      rawAttr &&
      rawAttr.toUpperCase() !== props.kicker.toUpperCase() &&
      !GENERIC_QUOTE_ATTRS.has(rawAttr.toLocaleLowerCase('tr-TR'))
        ? formatLocaleNumberInText(rawAttr, lang)
        : '';
    if (props.kicker) props.kicker = formatLocaleNumberInText(props.kicker, lang);
    props.icon = props.icon ? sanitizeIconName(props.icon, isStoryTone ? 'feather' : 'sparkles') : isStoryTone ? 'feather' : '';
  } else if (template === 'spectrum_gauge') {
    props.title = truncateAtWordBoundary(props.title || 'RISK LEVEL', 36, { maxWords: 4 });
    props.leftLabel = truncateAtWordBoundary(props.leftLabel || 'LOW', 14, { maxWords: 2 });
    props.rightLabel = truncateAtWordBoundary(props.rightLabel || 'HIGH', 14, { maxWords: 2 });
    props.value = Math.max(0, Math.min(100, Number(props.value ?? 50)));
    props.valueDisplay = truncateAtWordBoundary(props.valueDisplay || `${Math.round(props.value)}%`, 18, { maxWords: 3 });
    props.zone = ['low', 'mid', 'high'].includes(String(props.zone || '').toLowerCase())
      ? String(props.zone).toLowerCase()
      : props.value >= 67
        ? 'high'
        : props.value >= 34
          ? 'mid'
          : 'low';
  } else if (template === 'kinetic_beat') {
    const fb = buildGroundedKineticBeat(cleanExcerpt);
    const rawKicker = truncateAtWordBoundary(props.kicker ?? (isStoryTone ? '' : fb.kicker), 26, { maxWords: 3 });
    props.kicker = isStoryTone && isCorporateLabel(rawKicker) ? '' : rawKicker;
    if (Array.isArray(props.lines) && props.lines.length > 0) {
      props.lines = props.lines.map((l) => formatLocaleNumberInText(normalizeEditorialText(l), lang)).filter(Boolean).slice(0, 4);
    }
    const rawTxt = normalizeEditorialText(props.text || (Array.isArray(props.lines) ? props.lines.join(' ') : '') || fb.text);
    props.text = cleanMidSentenceFragment(rawTxt, { lang, maxWords: 15, maxChars: 124 });
    const rawKhl = truncateAtWordBoundary(props.highlightWord || pickHighlightPhrase(props.text, lang), 38, { maxWords: 4 });
    props.highlightWord = formatLocaleNumberInText(sanitizeHighlightWord(rawKhl, props.text, lang), lang);
    if (props.kicker) props.kicker = formatLocaleNumberInText(props.kicker, lang);
    props.mood = ['neutral', 'accent', 'warning'].includes(String(props.mood || '').toLowerCase()) ? String(props.mood).toLowerCase() : fb.mood;
    props.icon = props.icon ? sanitizeIconName(props.icon, isStoryTone ? 'heart' : 'sparkles') : isStoryTone ? 'feather' : '';
  } else if (template === 'code_window') {
    const fixBrokenHex = (s) =>
      String(s ?? '').replace(/\b(background(?:-color)?|color|border(?:-color)?|fill|stroke)\s*:\s*#\s*(;|$)/gi, '$1: #121316$2');
    const rawCode = Array.isArray(props.codeLines)
      ? props.codeLines.map((l) => fixBrokenHex(l).trimEnd().slice(0, 74)).filter((l) => l.trim().length > 0)
      : [];
    const hasFakeStep = rawCode.some((l) => /^\s*const\s+step\d+\s*=/i.test(l));
    if (rawCode.length < 2 || hasFakeStep) {
      const realCode = buildRealisticCodeWindowOrNull(cleanExcerpt);
      if (realCode) {
        props = { ...props, ...realCode };
      } else {
        template = 'kinetic_beat';
        props = buildGroundedKineticBeat(cleanExcerpt);
        overrideReason = 'Fake/empty code_window replaced with Kinetic Beat';
      }
    } else {
      props.filename = truncateAtWordBoundary(props.filename || 'index.js', 36, { maxWords: 3 });
      const extM = props.filename.toLowerCase().match(/\.([a-z0-9]+)$/);
      const extLang = { py: 'py', css: 'css', scss: 'css', js: 'js', mjs: 'js', ts: 'ts', tsx: 'ts', json: 'json', sh: 'bash', bash: 'bash', html: 'html', sql: 'sql', txt: 'text', log: 'text' };
      const inferredLang = extM && extLang[extM[1]] ? extLang[extM[1]] : null;
      const rawLang = String(props.language || '').toLowerCase();
      props.language = inferredLang || (['js', 'ts', 'py', 'css', 'bash', 'json', 'html', 'sql', 'text'].includes(rawLang) ? rawLang : 'js');
      props.codeLines = rawCode.slice(0, 8);
      const hl = Number(props.highlightLine);
      props.highlightLine = Number.isInteger(hl) && hl >= 1 && hl <= props.codeLines.length ? hl : 1;
      props.callout = truncateAtWordBoundary(props.callout || '', 34, { maxWords: 5 });
    }
  } else if (template === 'browser_card') {
    // V4.0.2: If the spoken scene is an incoming phone/SMS notification ("Ekrana o bildirim düşüyor: Adres eksik..."),
    // route cleanly to V4.0.1 realistic OS social_toast instead of a browser_card!
    if (/(ekrana\s+o?\s*bildirim|bildirim\s+düş|adres\s+eksik.*iade|kargonuz\s+iade)/iu.test(cleanExcerpt)) {
      template = 'social_toast';
      props = buildGroundedSocialToast(cleanExcerpt);
      overrideReason = 'Incoming notification beat -> switched to realistic OS social_toast';
    } else {
      const fb = buildGroundedBrowserCard(cleanExcerpt);
      props.url = String(props.url || fb.url).trim().slice(0, 56);
      props.badge = truncateAtWordBoundary(props.badge || fb.badge, 16, { maxWords: 2 });
      props.title = truncateAtWordBoundary(props.title || fb.title, 62, { maxWords: 8 });
      props.body = truncateAtWordBoundary(props.body || '', 110, { maxWords: 16 });

      // V4.0.2 Strict Anti-Hallucination Guard: NEVER allow fabricated social view/like counts
      // (such as "1.200.000 Görüntülenme" or "10 Views") unless the spoken text actually mentions them!
      let rawPill = truncateAtWordBoundary(props.metricPill || fb.metricPill, 40, { maxWords: 6 });
      if (rawPill) {
        const pillMentionsSocialViews = /(görüntülenme|izlenme|beğeni|takipçi|abone|views?|likes?|followers?|subscribers?)/iu.test(rawPill);
        const excerptMentionsSocialViews = /(görüntülenme|izlenme|beğeni|takipçi|abone|views?|likes?|followers?|subscribers?)/iu.test(cleanExcerpt);
        const pillDigits = (rawPill.match(/\d[\d.,]*/g) || []).map((d) => d.replace(/[.,]/g, ''));
        const excerptDigits = (cleanExcerpt.match(/\d[\d.,]*/g) || []).map((d) => d.replace(/[.,]/g, ''));
        const hasUnsourcedDigit =
          pillDigits.length > 0 &&
          !pillDigits.some((pd) => excerptDigits.includes(pd));
        if ((pillMentionsSocialViews && !excerptMentionsSocialViews) || hasUnsourcedDigit) {
          rawPill = fb.metricPill && !/(görüntülenme|izlenme|views?)/iu.test(fb.metricPill) ? fb.metricPill : '';
        }
      }
      props.metricPill = rawPill;
      props.calloutStyle = ['circle', 'underline', 'none'].includes(String(props.calloutStyle || '').toLowerCase())
        ? (props.metricPill ? String(props.calloutStyle).toLowerCase() : 'none')
        : props.metricPill
          ? 'circle'
          : 'none';
      props.icon = sanitizeIconName(props.icon || fb.icon, 'globe');
    }
  } else if (template === 'social_toast') {
    const fb = buildGroundedSocialToast(cleanExcerpt);
    props.kicker = truncateAtWordBoundary(props.kicker || fb.kicker, 26, { maxWords: 3 });
    const quotedSms = cleanExcerpt.match(/["“]([^"”]{10,140})["”]/)?.[1]?.trim() || '';
    const richSpokenBody = quotedSms || (cleanExcerpt.split(/\s+/).length >= 6 ? truncateAtWordBoundary(cleanExcerpt, 118, { maxWords: 17 }) : '');
    const rawToasts = Array.isArray(props.toasts) && props.toasts.length > 0 ? props.toasts.slice(0, 3) : fb.toasts;
    props.toasts = rawToasts.map((t, tIdx) => {
      let sub = truncateAtWordBoundary(t?.subtitle || '', 118, { maxWords: 17 });
      // V4.0.1: Never leave a single-toast notification card with a bare 2-word stub ("Adres eksik")
      // when the spoken script contains the full 2-line notification message!
      if (rawToasts.length === 1 && tIdx === 0 && richSpokenBody && sub.split(/\s+/).filter(Boolean).length <= 3) {
        sub = richSpokenBody;
      }
      return {
        icon: sanitizeIconName(t?.icon || 'bell', 'bell'),
        app: truncateAtWordBoundary(t?.app || (lang === 'tr' ? 'MESAJLAR' : 'MESSAGES'), 20, { maxWords: 2 }),
        title: truncateAtWordBoundary(t?.title || fb.toasts[0]?.title || 'Update', 48, { maxWords: 7 }),
        subtitle: sub,
        value: truncateAtWordBoundary(t?.value || '', 20, { maxWords: 3 }),
        timeAgo: truncateAtWordBoundary(t?.timeAgo || (lang === 'tr' ? 'şimdi' : 'now'), 16, { maxWords: 3 }),
        tone: ['neutral', 'positive', 'negative'].includes(String(t?.tone || '').toLowerCase()) ? String(t.tone).toLowerCase() : 'neutral',
      };
    });
  } else if (template === 'claim_autopsy') {
    const rawParts = Array.isArray(props.parts) ? props.parts.slice(0, 4) : [];
    const cleanParts = rawParts
      .map((pt) => ({
        text: truncateAtWordBoundary(pt?.text || '', 50, { maxWords: 7 }),
        verdict: ['holds', 'shaky', 'false', 'missing'].includes(String(pt?.verdict || '').toLowerCase())
          ? String(pt.verdict).toLowerCase()
          : 'shaky',
        note: truncateAtWordBoundary(pt?.note || '', 34, { maxWords: 5 }),
        at: String(pt?.at || '').trim().split(/\s+/)[0] || '',
      }))
      .filter((pt) => pt.text);
    if (cleanParts.length < 2) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Incomplete claim_autopsy -> switched to Kinetic Beat';
    } else {
      props.kicker = truncateAtWordBoundary(props.kicker || 'CLAIM AUTOPSY', 24, { maxWords: 3 });
      props.claim = truncateAtWordBoundary(props.claim || cleanExcerpt, 96, { maxWords: 14 });
      props.parts = cleanParts;
      props.finalStamp = truncateAtWordBoundary(props.finalStamp || 'UNVERIFIED', 20, { maxWords: 2 }).toUpperCase();
    }
  } else if (template === 'document_forensics') {
    const rawLines = Array.isArray(props.lines)
      ? props.lines.map((l) => truncateAtWordBoundary(l, 72, { maxWords: 12 })).filter(Boolean).slice(0, 6)
      : [];
    if (rawLines.length < 2) {
      template = 'callout_zoom';
      props = buildCalloutZoomForSentence(cleanExcerpt);
      overrideReason = 'Insufficient document_forensics lines -> switched to Callout Zoom';
    } else {
      let rawDocType = truncateAtWordBoundary(props.docType || (lang === 'tr' ? 'BELGE KESİTİ' : 'DOCUMENT EXCERPT'), 26, { maxWords: 3 });
      const smsContext = /(?:^|[^\p{L}\p{N}])(sms|mesaj|bildirim|kargo|telefon|whatsapp|onay kodu|kısa mesaj)(?=$|[^\p{L}\p{N}])/iu.test(
        `${cleanExcerpt} ${props.title || ''} ${rawLines.join(' ')}`
      );
      if (smsContext && /^e-?mail|e-?posta$/i.test(rawDocType)) {
        rawDocType = lang === 'tr' ? 'SMS BİLDİRİMİ' : 'SMS MESSAGE';
      }
      props.docType = localizeDirectorBadge(rawDocType, lang).toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US');
      props.title = truncateAtWordBoundary(props.title || props.docType, 44, { maxWords: 6 });
      props.lines = rawLines;
      const rawMarks = Array.isArray(props.marks) && props.marks.length > 0
        ? props.marks.slice(0, 3)
        : [{ lineIndex: 0, type: 'highlight', note: lang === 'tr' ? 'Kritik madde' : 'Key clause', at: '' }];
      props.marks = rawMarks.map((m) => ({
        lineIndex: Math.max(0, Math.min(rawLines.length - 1, Number(m?.lineIndex) || 0)),
        type: ['highlight', 'circle', 'redact', 'strike'].includes(String(m?.type || '').toLowerCase())
          ? String(m.type).toLowerCase()
          : 'highlight',
        note: truncateAtWordBoundary(m?.note || '', 40, { maxWords: 6 }),
        at: String(m?.at || '').trim().split(/\s+/)[0] || '',
      }));
      props.stamp = props.stamp
        ? localizeDirectorBadge(truncateAtWordBoundary(props.stamp, 18, { maxWords: 2 }), lang).toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US')
        : '';
    }
  } else if (template === 'chat_thread') {
    const rawMsgs = Array.isArray(props.messages) ? props.messages.slice(0, 4) : [];
    const cleanMsgs = rawMsgs
      .map((m) => ({
        role: String(m?.role || 'ai').toLowerCase() === 'user' ? 'user' : 'ai',
        text: truncateAtWordBoundary(m?.text || '', 120, { maxWords: 18 }),
        at: String(m?.at || '').trim().split(/\s+/)[0] || '',
      }))
      .filter((m) => m.text);
    if (cleanMsgs.length < 2) {
      template = 'quote_card';
      props = buildGroundedQuoteCard(cleanExcerpt);
      overrideReason = 'Insufficient chat_thread messages -> switched to Quote Card';
    } else {
      props.header = truncateAtWordBoundary(props.header || 'AI ASSISTANT', 24, { maxWords: 3 }).toUpperCase();
      props.messages = cleanMsgs;
      if (props.flag && typeof props.flag === 'object' && props.flag.note) {
        props.flag = {
          messageIndex: Math.max(0, Math.min(cleanMsgs.length - 1, Number(props.flag.messageIndex) || cleanMsgs.length - 1)),
          phrase: truncateAtWordBoundary(props.flag.phrase || '', 30, { maxWords: 4 }),
          note: truncateAtWordBoundary(props.flag.note || '', 40, { maxWords: 6 }),
          tone: ['error', 'funny', 'insight'].includes(String(props.flag.tone || '').toLowerCase())
            ? String(props.flag.tone).toLowerCase()
            : 'error',
        };
      } else {
        props.flag = null;
      }
    }
  } else if (template === 'causal_chain') {
    const rawEvents = Array.isArray(props.events) ? props.events.slice(0, 5) : [];
    const GENERIC_CHAIN_LABELS = new Set(['tetikleyici', 'mekanizma', 'sonuç', 'trigger', 'mechanism', 'impact', 'step', 'effect', 'cause']);
    const cleanEvents = rawEvents
      .map((ev, idx, arr) => ({
        label: truncateAtWordBoundary(ev?.label || '', 30, { maxWords: 4 }),
        kind: ['cause', 'step', 'twist', 'effect'].includes(String(ev?.kind || '').toLowerCase())
          ? String(ev.kind).toLowerCase()
          : idx === 0
            ? 'cause'
            : idx === arr.length - 1
              ? 'effect'
              : 'step',
        icon: sanitizeIconName(ev?.icon || (idx === 0 ? 'zap' : idx === arr.length - 1 ? 'target' : 'layers'), 'layers'),
        at: String(ev?.at || '').trim().split(/\s+/)[0] || '',
      }))
      .filter((ev) => ev.label && !GENERIC_CHAIN_LABELS.has(ev.label.toLocaleLowerCase('tr-TR')));
    const uniqueLabels = new Set(cleanEvents.map((e) => e.label.toLocaleLowerCase('tr-TR')));
    if (cleanEvents.length < 3 || uniqueLabels.size < 3) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Generic/insufficient causal_chain events -> switched to Kinetic Beat';
    } else {
      props.kicker = truncateAtWordBoundary(props.kicker || (lang === 'tr' ? 'ZİNCİRLEME ETKİ' : 'CAUSAL CHAIN'), 24, { maxWords: 3 });
      props.title = truncateAtWordBoundary(props.title || '', 40, { maxWords: 5 });
      props.events = cleanEvents;
    }
  } else if (template === 'fork_path') {
    const rawBranches = Array.isArray(props.branches) ? props.branches.slice(0, 4) : [];
    const cleanBranches = rawBranches
      .map((br, idx, arr) => {
        let fate = ['chosen', 'dead_end', 'risky'].includes(String(br?.fate || '').toLowerCase())
          ? String(br.fate).toLowerCase()
          : idx === arr.length - 1
            ? 'chosen'
            : 'dead_end';
        const rawBadge = br?.badge ? truncateAtWordBoundary(br.badge, 18, { maxWords: 2 }) : '';
        return {
          label: truncateAtWordBoundary(br?.label || '', 38, { maxWords: 5 }),
          fate,
          ...(rawBadge && !(isStoryTone && isCorporateLabel(rawBadge)) ? { badge: rawBadge } : {}),
          note: truncateAtWordBoundary(br?.note || '', 42, { maxWords: 6 }),
          icon: sanitizeIconName(br?.icon || (fate === 'chosen' ? (isStoryTone ? 'heart' : 'rocket') : fate === 'dead_end' ? 'x' : (isStoryTone ? 'clock' : 'alert')), 'compass'),
          at: String(br?.at || '').trim().split(/\s+/)[0] || '',
        };
      })
      .filter((br) => br.label);
    if (cleanBranches.length < 2) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient fork_path branches -> switched to Kinetic Beat';
    } else {
      props.question = truncateAtWordBoundary(props.question || 'Which path works?', 52, { maxWords: 8 });
      if (props.kicker && isStoryTone && isCorporateLabel(props.kicker)) props.kicker = '';
      props.branches = cleanBranches;
    }
  } else if (template === 'evidence_board') {
    const rawNodes = Array.isArray(props.nodes) ? props.nodes.slice(0, 6) : [];
    const seenIds = new Set();
    const cleanNodes = rawNodes
      .map((nd, idx) => {
        let id = String(nd?.id || `n${idx + 1}`).trim() || `n${idx + 1}`;
        while (seenIds.has(id)) id = `${id}_${idx + 1}`;
        seenIds.add(id);
        return {
          id,
          label: truncateAtWordBoundary(nd?.label || '', 34, { maxWords: 5 }),
          note: truncateAtWordBoundary(nd?.note || '', 40, { maxWords: 6 }),
          icon: sanitizeIconName(nd?.icon || (nd?.unknown ? 'alert' : 'file_text'), 'file_text'),
          unknown: Boolean(nd?.unknown),
          at: String(nd?.at || '').trim().split(/\s+/)[0] || '',
        };
      })
      .filter((nd) => nd.label);
    if (cleanNodes.length < 3) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient evidence_board nodes -> switched to Kinetic Beat';
    } else {
      const validIds = new Set(cleanNodes.map((n) => n.id));
      const rawLinks = Array.isArray(props.links) ? props.links.slice(0, 6) : [];
      const cleanLinks = rawLinks
        .map((lk) => ({
          from: String(lk?.from || '').trim(),
          to: String(lk?.to || '').trim(),
          label: truncateAtWordBoundary(lk?.label || '', 24, { maxWords: 3 }),
          at: String(lk?.at || '').trim().split(/\s+/)[0] || '',
        }))
        .filter((lk) => validIds.has(lk.from) && validIds.has(lk.to) && lk.from !== lk.to);
      if (cleanLinks.length === 0) {
        for (let i = 0; i < cleanNodes.length - 1; i++) {
          cleanLinks.push({ from: cleanNodes[i].id, to: cleanNodes[i + 1].id, label: '', at: '' });
        }
      }
      props.kicker = truncateAtWordBoundary(props.kicker || 'EVIDENCE BOARD', 24, { maxWords: 3 });
      props.title = truncateAtWordBoundary(props.title || '', 44, { maxWords: 5 });
      props.nodes = cleanNodes;
      props.links = cleanLinks;
    }
  } else if (template === 'system_map') {
    const rawNodes = Array.isArray(props.nodes) ? props.nodes.slice(0, 6) : [];
    const seenIds = new Set();
    const cleanNodes = rawNodes
      .map((nd, idx) => {
        let id = String(nd?.id || `sys_${idx + 1}`).trim() || `sys_${idx + 1}`;
        while (seenIds.has(id)) id = `${id}_${idx + 1}`;
        seenIds.add(id);
        const role = ['client', 'service', 'data', 'external'].includes(String(nd?.role || '').toLowerCase())
          ? String(nd.role).toLowerCase()
          : 'service';
        return {
          id,
          label: truncateAtWordBoundary(nd?.label || '', 30, { maxWords: 4 }),
          role,
          icon: sanitizeIconName(nd?.icon || (role === 'client' ? 'globe' : role === 'data' ? 'database' : role === 'external' ? 'zap' : 'cpu'), 'cpu'),
        };
      })
      .filter((nd) => nd.label);
    if (cleanNodes.length < 3) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient system_map nodes -> switched to Kinetic Beat';
    } else {
      const validIds = new Set(cleanNodes.map((n) => n.id));
      const rawFlows = Array.isArray(props.flows) ? props.flows.slice(0, 6) : [];
      const cleanFlows = rawFlows
        .map((fl) => ({
          from: String(fl?.from || '').trim(),
          to: String(fl?.to || '').trim(),
          label: truncateAtWordBoundary(fl?.label || '', 22, { maxWords: 3 }),
          at: String(fl?.at || '').trim().split(/\s+/)[0] || '',
        }))
        .filter((fl) => validIds.has(fl.from) && validIds.has(fl.to) && fl.from !== fl.to);
      if (cleanFlows.length === 0) {
        for (let i = 0; i < cleanNodes.length - 1; i++) {
          cleanFlows.push({ from: cleanNodes[i].id, to: cleanNodes[i + 1].id, label: '', at: '' });
        }
      }
      props.kicker = truncateAtWordBoundary(props.kicker || 'SYSTEM MAP', 24, { maxWords: 3 });
      props.title = truncateAtWordBoundary(props.title || '', 44, { maxWords: 5 });
      props.nodes = cleanNodes;
      props.flows = cleanFlows;
      const failId = String(props.failureId || '').trim();
      props.failureId = validIds.has(failId) ? failId : '';
    }
  } else if (template === 'layer_peel') {
    const rawLayers = Array.isArray(props.layers) ? props.layers.slice(0, 3) : [];
    const cleanLayers = rawLayers
      .map((ly) => ({
        label: truncateAtWordBoundary(ly?.label || '', 42, { maxWords: 5 }),
        note: truncateAtWordBoundary(ly?.note || '', 54, { maxWords: 8 }),
        icon: sanitizeIconName(ly?.icon || 'layers', 'layers'),
        at: String(ly?.at || '').trim().split(/\s+/)[0] || '',
      }))
      .filter((ly) => ly.label);
    const coreObj = props.core && typeof props.core === 'object' ? props.core : null;
    const cleanCoreLabel = truncateAtWordBoundary(coreObj?.label || '', 44, { maxWords: 5 });
    if (cleanLayers.length < 2 || !cleanCoreLabel) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Incomplete layer_peel -> switched to Kinetic Beat';
    } else {
      props.kicker = truncateAtWordBoundary(props.kicker || 'BENEATH THE SURFACE', 26, { maxWords: 3 });
      props.layers = cleanLayers;
      props.core = {
        label: cleanCoreLabel,
        note: truncateAtWordBoundary(coreObj?.note || '', 56, { maxWords: 8 }),
        icon: sanitizeIconName(coreObj?.icon || 'cpu', 'cpu'),
      };
    }
  } else if (template === 'loop_cycle') {
    const rawNodes = Array.isArray(props.nodes) ? props.nodes.slice(0, 5) : [];
    const cleanNodes = rawNodes
      .map((nd) => ({
        label: truncateAtWordBoundary(nd?.label || '', 28, { maxWords: 4 }),
        icon: sanitizeIconName(nd?.icon || 'sparkles', 'sparkles'),
        at: String(nd?.at || '').trim().split(/\s+/)[0] || '',
      }))
      .filter((nd) => nd.label);
    if (cleanNodes.length < 3) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Insufficient loop_cycle nodes -> switched to Kinetic Beat';
    } else {
      props.kicker = truncateAtWordBoundary(props.kicker || 'FEEDBACK LOOP', 24, { maxWords: 3 });
      props.title = truncateAtWordBoundary(props.title || '', 44, { maxWords: 5 });
      props.centerLabel = truncateAtWordBoundary(props.centerLabel || 'CYCLE', 22, { maxWords: 2 }).toUpperCase();
      props.nodes = cleanNodes;
      const ampIdx = Number(props.amplifyIndex);
      props.amplifyIndex = Number.isInteger(ampIdx) && ampIdx >= 0 && ampIdx < cleanNodes.length ? ampIdx : cleanNodes.length - 1;
    }
  } else if (template === 'before_after_wipe') {
    const bObj = props.before && typeof props.before === 'object' ? props.before : null;
    const aObj = props.after && typeof props.after === 'object' ? props.after : null;
    const bLabel = truncateAtWordBoundary(bObj?.label || '', 32, { maxWords: 4 });
    const aLabel = truncateAtWordBoundary(aObj?.label || '', 32, { maxWords: 4 });
    if (!bLabel || !aLabel) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = 'Incomplete before_after_wipe -> switched to Kinetic Beat';
    } else {
      props.kicker = truncateAtWordBoundary(props.kicker || 'TRANSFORMATION', 24, { maxWords: 3 });
      props.before = {
        label: bLabel,
        detail: truncateAtWordBoundary(bObj?.detail || '', 54, { maxWords: 8 }),
        icon: sanitizeIconName(bObj?.icon || 'clock', 'clock'),
        points: Array.isArray(bObj?.points)
          ? bObj.points.map((x) => truncateAtWordBoundary(x, 42, { maxWords: 6 })).filter(Boolean).slice(0, 3)
          : [],
      };
      props.after = {
        label: aLabel,
        detail: truncateAtWordBoundary(aObj?.detail || '', 54, { maxWords: 8 }),
        icon: sanitizeIconName(aObj?.icon || 'rocket', 'rocket'),
        points: Array.isArray(aObj?.points)
          ? aObj.points.map((x) => truncateAtWordBoundary(x, 42, { maxWords: 6 })).filter(Boolean).slice(0, 3)
          : [],
      };
      props.wipeAt = String(props.wipeAt || '').trim().split(/\s+/)[0] || '';
    }
  } else if (template === 'custom_scene') {
    const rawId = String(props.sceneId || '').trim();
    const isStrictDocTone = tone === 'investigative' || tone === 'documentary';
    const genreViolation = (isStrictDocTone && STORY_ONLY_SCENE_IDS.has(rawId)) || (isStoryTone && !STORY_ONLY_SCENE_IDS.has(rawId) && DOC_SAFE_SCENE_IDS.has(rawId));
    // V3.8.1: Block unsourced multi_bar_rank / donut_breakdown when sentence has < 2 real numbers & no explicit items/slices
    const unsourcedChartViolation =
      (rawId === 'multi_bar_rank' && !Array.isArray(props.items) && extractMetricsFromSentence(cleanExcerpt).length < 2) ||
      (rawId === 'donut_breakdown' && !Array.isArray(props.slices) && extractMetricsFromSentence(cleanExcerpt).length < 2);
    // V4.0.2 / V4.3 Strict Topic & Completeness Gates on custom_scene
    const isLeakyPipeValid = /(?:maaş|brüt|net\s+gelir|vergi\s+kesinti|bütçe|fatura|abonelik\s+gider|salary|gross.*net|tax\s+deduction|budget\s+leak)/iu.test(cleanExcerpt);
    const topicViolation =
      (rawId === 'leaking_pipe_money' && !isLeakyPipeValid) ||
      (rawId === 'verdict_stamp_card' && isForbiddenVerdictScene(cleanExcerpt)) ||
      (rawId === 'magnifying_glass_scan' && !hasEnoughMagnifierDetail(cleanExcerpt)) ||
      (FINANCE_ONLY_SCENE_IDS.has(rawId) && !isFinanceSceneContext(cleanExcerpt)) ||
      (rawId === 'urgency_countdown' && !isUrgencySceneContext(cleanExcerpt)) ||
      (rawId === 'decision_branch' && !props.leftDesc && !deriveDecisionBranchFromText(cleanExcerpt, lang));
    const matched = pickCustomSceneForText(cleanExcerpt, { lang, tone });
    if (topicViolation && !matched) {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(cleanExcerpt);
      overrideReason = `Off-topic custom_scene (${rawId}) -> switched to Kinetic Beat`;
    } else {
      const safeId = ALLOWED_CUSTOM_SCENE_IDS.has(rawId) && !genreViolation && !unsourcedChartViolation && !topicViolation
        ? rawId
        : matched?.sceneId || (isStoryTone ? 'cutout_lantern_roots' : 'contract_clause_zoom');
      const fb = buildCustomScenePropsForText(safeId, cleanExcerpt, { lang });
      // V4.3 Source-of-Truth Merge: Gemini / caller-supplied grounded props ALWAYS win over local defaults!
      const mergedProps = { ...fb };
      for (const [k, v] of Object.entries(props || {})) {
        const fbHasNonEmptyArr = Array.isArray(mergedProps[k]) && mergedProps[k].length > 0;
        const fbHasNonEmptyStr = typeof mergedProps[k] === 'string' && mergedProps[k].length > 0;
        if (v === undefined || v === null) continue;
        if (v === '' && fbHasNonEmptyStr) continue;
        if (Array.isArray(v) && v.length === 0 && fbHasNonEmptyArr) continue;
        mergedProps[k] = v;
      }
      props = { ...mergedProps, sceneId: safeId };
      if (props.requireGroundedData === true && !props.leftItems?.length && !props.lines?.length && !props.focusLine) {
        template = 'kinetic_beat';
        props = buildGroundedKineticBeat(cleanExcerpt);
        overrideReason = `Insufficient grounded data for ${safeId} -> switched to Kinetic Beat`;
      } else {
        const rawCap = props.caption !== undefined ? props.caption : fb.caption;
        props.caption = cleanMidSentenceFragment(rawCap, { lang, maxWords: 9, maxChars: 72 });
        for (const subField of ['subtitle', 'subtext', 'footerNote', 'detail', 'focusLine', 'focusText', 'excerpt', 'highlight']) {
          if (typeof props[subField] === 'string' && props[subField].trim()) {
            props[subField] = cleanMidSentenceFragment(props[subField], { lang, maxWords: 10, maxChars: 78 });
          }
        }
        props.badgeText = formatLocaleNumberInText(
          localizeDirectorBadge(truncateAtWordBoundary(props.badgeText !== undefined ? props.badgeText : fb.badgeText, 28, { maxWords: 4 }), lang),
          lang
        );
        props.tagLeft = formatLocaleNumberInText(
          localizeDirectorBadge(truncateAtWordBoundary(props.tagLeft !== undefined ? props.tagLeft : fb.tagLeft, 24, { maxWords: 3 }), lang),
          lang
        );
        props.tagRight = formatLocaleNumberInText(
          localizeDirectorBadge(truncateAtWordBoundary(props.tagRight !== undefined ? props.tagRight : fb.tagRight, 24, { maxWords: 3 }), lang),
          lang
        );
        const hw = String(props.hatchWipe || 'none').trim().toLowerCase();
        props.hatchWipe = ALLOWED_HATCH_WIPES.has(hw) ? hw : 'none';
      }
    }
  }

  // V3.8 / V4.0.2: Strip unmatched stray quotes (") across ALL visible string props & subtitles
  for (const field of ['headline', 'quote', 'text', 'highlightQuote', 'caption', 'title', 'subtitle', 'subtext', 'footerNote', 'detail', 'claim', 'focusLine', 'focusText', 'highlight', 'excerpt', 'tagLeft', 'tagRight']) {
    if (typeof props[field] === 'string' && /["“”]/.test(props[field])) {
      props[field] = balanceOrStripQuotes(props[field]);
    }
  }

  // V3.7 Bug 3 Fix: Guarantee 0 English badge/kicker leakage in Turkish renders across ALL templates
  if (lang === 'tr') {
    for (const field of ['kicker', 'topBadge', 'badge', 'badgeText', 'source', 'sourceLabel', 'stamp', 'finalStamp', 'docType', 'tagLeft', 'tagRight']) {
      if (typeof props[field] === 'string' && props[field].trim()) {
        props[field] = localizeDirectorBadge(props[field], 'tr');
      }
    }
  }

  if (props.topBadge) props.topBadge = formatLocaleNumberInText(props.topBadge, lang);
  if (props.badge && template !== 'headline_card') props.badge = formatLocaleNumberInText(props.badge, lang);
  if (props.metricPill) props.metricPill = formatLocaleNumberInText(props.metricPill, lang);
  if (props.sketchKind && !ALLOWED_MICRO_SKETCHES.has(String(props.sketchKind).toLowerCase())) {
    delete props.sketchKind;
  }
  if (props.accentStyle && !ALLOWED_ACCENT_STYLES.has(props.accentStyle)) delete props.accentStyle;
  if (props.layout && !ALLOWED_LAYOUTS.has(props.layout)) props.layout = 'centered';
  if (props.cameraMove && !ALLOWED_CAMERA_MOVES.has(props.cameraMove)) delete props.cameraMove;
  if (props.footerVisual && !ALLOWED_FOOTER_VISUALS.has(String(props.footerVisual).toLowerCase())) {
    props.footerVisual = 'auto';
  }
  const cleanMascot = sanitizeMascotProp(props.mascot);
  if (cleanMascot) props.mascot = cleanMascot;
  else delete props.mascot;

  return { template, props, overrideReason };
}

function isCooldownSafe(list, idx, tpl, cooldown = TEMPLATE_COOLDOWN) {
  if (tpl === 'broll_placeholder') return true;
  // custom_scene spans 12 distinct visual worlds; pacing allows up to 2 consecutive custom scenes
  // with unique sceneIds (enforced by dedicated illustrative guardrail pass), never 3 in a row.
  if (tpl === 'custom_scene') {
    const prev1 = idx - 1 >= 0 ? list[idx - 1]?.template : null;
    const prev2 = idx - 2 >= 0 ? list[idx - 2]?.template : null;
    return !(prev1 === 'custom_scene' && prev2 === 'custom_scene');
  }
  for (let back = 1; back <= cooldown; back++) {
    if (idx - back >= 0 && list[idx - back]?.template === tpl) return false;
  }
  let gfxSeen = 0;
  for (let j = idx - 1; j >= 0 && gfxSeen < cooldown; j--) {
    const t = list[j]?.template;
    if (t && t !== 'broll_placeholder' && t !== 'custom_scene') {
      if (t === tpl) return false;
      gfxSeen++;
    }
  }
  return true;
}

/**
 * Picks a cooldown-safe graphic strictly grounded in scene `idx`.
 * When no structured local candidate applies, falls back ONLY to SAFE_NARRATIVE_TEMPLATES
 * (`kinetic_beat`, `quote_card`, `callout_zoom`, `headline_card`) — NEVER chops prose into fake charts/code/flows!
 */
function pickGroundedCooldownSafeGraphic(
  list,
  idx,
  localEval,
  { usageCounts, maxHeadlines, seenHeroMetrics, lang = 'en' }
) {
  const isTr = lang === 'tr';
  const sc = list[idx];
  const excerpt = normalizeEditorialText(sc.scriptExcerpt || '');

  const isAllowedCandidate = (tpl, props, checkForward = true) => {
    if (!tpl || tpl === 'broll_placeholder') return false;
    if (tpl === 'headline_card' && (usageCounts.get('headline_card') || 0) >= maxHeadlines) return false;
    if (!isCooldownSafe(list, idx, tpl)) return false;
    if (checkForward) {
      for (let fwd = 1; fwd <= TEMPLATE_COOLDOWN; fwd++) {
        if (idx + fwd < list.length && list[idx + fwd]?.template === tpl) return false;
      }
    }
    if (['rolling_counter', 'progress_meter'].includes(tpl) && seenHeroMetrics) {
      const vals = collectPropsNumericValues(tpl, props);
      if (vals.length > 0 && vals.every((v) => seenHeroMetrics.has(v.key))) return false;
    }
    return true;
  };

  // 1) Prefer genuine scored local candidates (structured data/code/web/toast when truly supported)
  const localCands = [...(localEval?.candidates || [])]
    .filter((c) => isAllowedCandidate(c.template, c.props, true))
    .sort((a, b) => (b.score - (usageCounts.get(b.template) || 0) * 10) - (a.score - (usageCounts.get(a.template) || 0) * 10));

  if (localCands.length > 0) {
    return { template: localCands[0].template, props: { ...localCands[0].props }, aiReason: localCands[0].aiReason };
  }

  // 2) Safe narrative pool ONLY (4 distinct templates => mathematically guarantees Cooldown = 3!)
  const orderedSafe = [...SAFE_NARRATIVE_TEMPLATES].sort((a, b) => (usageCounts.get(a) || 0) - (usageCounts.get(b) || 0));
  for (const tpl of orderedSafe) {
    if (isAllowedCandidate(tpl, {}, true)) {
      return {
        template: tpl,
        props: buildSafeNarrativeFallback(tpl, excerpt),
        aiReason: isTr ? `Güvenli anlatı kartı (${tpl})` : `Clean narrative card (${tpl})`,
      };
    }
  }
  for (const tpl of orderedSafe) {
    if (isCooldownSafe(list, idx, tpl)) {
      return {
        template: tpl,
        props: buildSafeNarrativeFallback(tpl, excerpt),
        aiReason: isTr ? `Şablon soğuma dengesi (${tpl})` : `Cooldown-safe narrative (${tpl})`,
      };
    }
  }

  return {
    template: 'kinetic_beat',
    props: buildGroundedKineticBeat(excerpt),
    aiReason: isTr ? 'Kinetik tipografi seçildi' : 'Kinetic Beat selected',
  };
}

/**
 * V3.7 Automatic "1, 2, 3" Step Sequence Detector:
 * Detects sequential steps ("Bir: ... İki: ... Üç: ...", "Birincisi... İkincisi... Üçüncüsü...",
 * "1. ... 2. ... 3. ...", "İlk adım... İkinci adım... Üçüncü adım...") and assigns
 * sequential `numbered_step_card` scenes (stepIndex 1..N, totalSteps N, accumulated prevSteps).
 */
function parseStepOpener(excerpt = '') {
  const s = normalizeEditorialText(excerpt);
  if (!s) return null;
  // Normalize Turkish dotted capital İ -> i before regex matching (JS /iu does NOT fold U+0130 to ASCII i!)
  const low = s.toLocaleLowerCase('tr-TR');
  const patterns = [
    { step: 1, rx: /^(?:bir|1|birincisi|birinci\s+(?:adım|kural|refleks|nokta|madde)|ilk\s+(?:adım|kural|refleks|nokta|madde)|first(?:ly)?|step\s*1)\s*[,:.)—–-]+\s*/u },
    { step: 1, rx: /^(?:birincisi|birinci\s+(?:adım|kural|refleks|nokta|madde)|ilk\s+(?:adım|kural|refleks|nokta|madde))\s+/u },
    { step: 2, rx: /^(?:iki|2|ikincisi|ikinci\s+(?:adım|kural|refleks|nokta|madde)|second(?:ly)?|step\s*2)\s*[,:.)—–-]+\s*/u },
    { step: 2, rx: /^(?:ikincisi|ikinci\s+(?:adım|kural|refleks|nokta|madde))\s+/u },
    { step: 3, rx: /^(?:üç|3|üçüncüsü|üçüncü\s+(?:adım|kural|refleks|nokta|madde)|third(?:ly)?|step\s*3)\s*[,:.)—–-]+\s*/u },
    { step: 3, rx: /^(?:üçüncüsü|üçüncü\s+(?:adım|kural|refleks|nokta|madde))\s+/u },
    { step: 4, rx: /^(?:dört|4|dördüncüsü|dördüncü\s+(?:adım|kural|refleks|nokta|madde)|fourth(?:ly)?|step\s*4)\s*[,:.)—–-]+\s*/u },
    { step: 4, rx: /^(?:dördüncüsü|dördüncü\s+(?:adım|kural|refleks|nokta|madde))\s+/u },
    { step: 5, rx: /^(?:beş|5|beşincisi|beşinci\s+(?:adım|kural|refleks|nokta|madde)|fifth(?:ly)?|step\s*5)\s*[,:.)—–-]+\s*/u },
  ];
  for (const p of patterns) {
    const m = low.match(p.rx);
    if (m) {
      const sepMatch = s.match(/^[^,:.)—–-]+[,:.)—–-]+\s*/u);
      const hasPunct = /[,:.)—–-]/.test(m[0]);
      const body = (sepMatch && hasPunct ? s.slice(sepMatch[0].length) : s.slice(m[0].length)).trim();
      if (body.length >= 4) {
        return { step: p.step, body };
      }
    }
  }
  return null;
}

// V3.8 Global Post-Chunk Pass 1: High-confidence semantic reservation rules.
// Runs ONCE globally across ALL merged scenes so early chunks can NEVER steal topic scenes!
const PASS1_GLOBAL_RESERVATIONS = [
  { sceneId: 'threshold_scale', rx: /(?:15\.000|15\s*tl|15\s*lira).*(?:simit|15\.000|istese|küçük|tutar|eşik)|simit.*(?:15|lira|tl)/iu, score: 135 },
  { sceneId: 'cognitive_fatigue_meter', rx: /yorgun|tehlike alarmını kapat|dikkat dağınıklığı|zihinsel yorgun/iu, score: 134 },
  { sceneId: 'card_cvv_anatomy', rx: /(?:kredi kartı|kart numara|kart bilgi).*(?:son kullanma|3 haneli|üç haneli|cvv|güvenlik kodu)/iu, score: 135 },
  { sceneId: 'database_leak_grid', rx: /sızmış.*(?:veri\s*taban|veritaban|e-ticaret|numara)|veri\s*sızıntı|numara\s*listeleri/iu, score: 134 },
  { sceneId: 'network_broadcast_blast', rx: /tek bir tuşla.*(?:yüz bin|binlerce)|toplu sms|yüz binlerce.*(?:numara|mesaj|gönder)/iu, score: 134 },
  { sceneId: 'funnel_drop', rx: /(?:100\.000|yüz bin).*(?:99\.500|500|binde beş)|99\.500|binde beş/iu, score: 136 },
  { sceneId: 'logistics_volume', rx: /milyonlarca.*(?:paket|kargo)|dağıtımda.*(?:kargo|paket)|günlük kargo/iu, score: 133 },
  { sceneId: 'cross_border_route', rx: /yurt dışındaki.*(?:sms|geçit)|yurt dışı.*geçit|sınır ötesi/iu, score: 135 },
  { sceneId: 'sms_thread_spoof', rx: /sms spoofing|gönderici başlığı|eski mesajların.*altına|aynı sohbet/iu, score: 136 },
  { sceneId: 'horizontal_timeline', rx: /eskiden.*(?:amatör|elle)|artık öyle çalışmıyor|eskiden.*bugün/iu, score: 132 },
  { sceneId: 'live_keystroke_stream', rx: /websocket|klavyeden bastığın her tuş|tuşa bastığın anda|tuş vuruşu.*panel/iu, score: 136 },
  { sceneId: 'middleman_proxy', rx: /operatörün ekranına|canlı kumanda paneli|ortadaki.*aracı|proxy/iu, score: 134 },
  { sceneId: 'fake_loading_spinner', rx: /lütfen bekleyin|dönen.*(?:çark|çember)|yönlendiriliyorsunuz|sahte.*yükleniyor/iu, score: 135 },
  // V3.8.1: Prefer real amount (38.500 / tutarı okumadan / işlem için şifreniz) over generic "3D Secure" questions!
  {
    sceneId: 'otp_trap_highlight',
    rx: /(?:38\.500|\d{2,3}\.\d{3}\s*(?:tl|lira)|tutarı okumadan|işlem için şifreniz).*(?:3d\s*secure|onay kodu|şifre|6 haneli|altı haneli|doğrulama)|(?:3d\s*secure|onay kodu).*(?:38\.500|tutarı okumadan|işlem için şifreniz)/iu,
    priorityBonusRx: /38\.500|tutarı okumadan|işlem için şifreniz/iu,
    score: 138,
  },
  { sceneId: 'key_handover', rx: /kendi elinle.*(?:anahtar|kapı)|kapısını açıp.*anahtar|anahtarı.*ver/iu, score: 135 },
  { sceneId: 'escalation_curve', rx: /(?:50 bin|100 bin).*(?:borca dönüş|borç|katlan|tırman)|borca dönüşmesi/iu, score: 133 },
  { sceneId: 'myth_vs_reality', rx: /kapüşonlu|karanlık oda.*dahi|dahi.*san|sadece.*yaşlılar/iu, score: 134 },
  { sceneId: 'saas_pricing_card', rx: /phishing-as-a-service|7\/24 teknik destek|hazır.*phishing kit|aylık abonelik.*kit/iu, score: 136 },
  { sceneId: 'revenue_split_chain', rx: /yazılımı yazan kişi riski almıyor|aylık kira.*kâr payı|aylık kira.*kar payı|yazılımcı.*riski alm/iu, score: 136 },
  { sceneId: 'countdown_respawn', rx: /kapatıldığı an|(?:3|üç) dakika içinde.*yenisi|kapatılsa bile.*yenisi/iu, score: 135 },
  { sceneId: 'shield_lock_rules', rx: /(?:üç refleks|korunmak için|altın kural|kendini kalıcı olarak.*koru)/iu, score: 131 },
  // V4.2 Pack C Pass 1 Locks (EP02 IBAN Rental / Money Mule & Evergreen Chronology/Finance)
  { sceneId: 'telegram_job_scam', rx: /telegram.*(?:ilan|komisyon|arbitraj|ekip)|kripto\s+arbitrajı|hesap\s+ortakları|günlük\s+[\d.]+\s*(?:[-–]\s*[\d.]+\s*)?(?:tl|lira).*komisyon/iu, score: 136 },
  { sceneId: 'money_layering_web', rx: /katmanlama|parçalara\s+bölünüyor|ön\s+ödemeli\s+cüzdan|örümcek\s+ağı|usdt|trc20|soğuk\s+cüzdan/iu, score: 137 },
  { sceneId: 'case_file_explosion', rx: /ağır\s+ceza|ayrı\s+ayrı\s+dosya|ayrı\s+dava|tck\s*158|4\s+yıldan\s+10\s+yıla|on\s+iki\s+ayrı|12\s+ayrı.*dosya/iu, score: 137 },
  { sceneId: 'triangle_scam_diagram', rx: /üçgen\s+dolandırıcılık|yanlışlıkla.*(?:para|iban|geldi).*başka\s+iban|bankanı\s+arayıp\s+iade|gönderene\s+iade/iu, score: 137 },
];

const CHRONO_STAMP_PASS1_RX =
  /(?:^|[^\p{L}\p{N}])(dakika\s+(?:sıfır|bir|iki|üç|dört|beş|\d+)|(?:bir|iki|üç|dört|beş|\d+)\s+(?:dakika|saat|ay|yıl)\s+sonra|ve\s+şimdi\s+bugüne|şimdi\s+bugüne|minute\s+(?:zero|one|two|three|four|five|\d+)|\d+\s+(?:months?|years?|hours?)\s+later)(?=$|[^\p{L}\p{N}])/iu;

function applyGlobalPass1SemanticLock(scenes, lockedStepIndices, { lang = 'tr', tone = 'documentary' } = {}) {
  const lockedPass1Indices = new Set();
  if (tone === 'story' || !Array.isArray(scenes) || scenes.length === 0) return lockedPass1Indices;
  const isTr = lang === 'tr';
  const claimedSceneIndices = new Set(lockedStepIndices);
  const claimedSceneIds = new Set();

  // V4.2 Chronological Chapter Stamp Lock (allowed multiple times per episode for "Dakika sıfır.", "Dakika bir.", "+3 AY", etc.)
  for (let i = 0; i < scenes.length; i++) {
    if (claimedSceneIndices.has(i)) continue;
    const sc = scenes[i];
    if (!sc || sc.template === 'broll_placeholder') continue;
    const rawEx = normalizeEditorialText(sc.scriptExcerpt || '');
    const wc = rawEx.split(/\s+/).filter(Boolean).length;
    if (wc <= 10 && CHRONO_STAMP_PASS1_RX.test(rawEx.toLocaleLowerCase('tr-TR'))) {
      const built = buildCustomScenePropsForText('timeline_chapter_stamp', rawEx, { lang });
      sc.template = 'custom_scene';
      sc.props = { ...built, _lockedPass1: true };
      sc.aiReason = isTr
        ? `Kronolojik zaman damgası (${built.timeStamp}) → timeline_chapter_stamp`
        : `Chronological time stamp (${built.timeStamp}) → timeline_chapter_stamp`;
      claimedSceneIndices.add(i);
      lockedPass1Indices.add(i);
    }
  }

  // First: release any premature chunk assignment of a Pass 1 topic sceneId that does NOT genuinely match its rule
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    if (sc.template !== 'custom_scene') continue;
    const sid = String(sc.props?.sceneId || '').trim();
    if (sid === 'numbered_step_card' && !lockedStepIndices.has(i)) {
      sc.template = 'kinetic_beat';
      sc.props = buildGroundedKineticBeat(sc.scriptExcerpt || '');
      sc.aiReason = isTr ? 'Tekil adım kartı temizlendi → Kinetik Tipografi' : 'Standalone step card cleared → Kinetic Beat';
      continue;
    }
    const rule = PASS1_GLOBAL_RESERVATIONS.find((r) => r.sceneId === sid);
    if (rule && !rule.rx.test(normalizeEditorialText(sc.scriptExcerpt || '').toLocaleLowerCase('tr-TR'))) {
      sc.template = 'kinetic_beat';
      sc.props = buildGroundedKineticBeat(sc.scriptExcerpt || '');
      sc.aiReason = isTr ? 'Erken sahne serbest bırakıldı → Pass 1 kilidi' : 'Released premature topic scene for Pass 1';
    }
  }

  // Second: scan ALL merged scenes globally for each Pass 1 reservation and lock the highest-scoring true match!
  for (const rule of PASS1_GLOBAL_RESERVATIONS) {
    if (claimedSceneIds.has(rule.sceneId)) continue;
    let bestIdx = -1;
    let bestMatchScore = -1;
    for (let i = 0; i < scenes.length; i++) {
      if (claimedSceneIndices.has(i)) continue;
      const sc = scenes[i];
      if (!sc || sc.template === 'broll_placeholder') continue;
      const low = normalizeEditorialText(sc.scriptExcerpt || '').toLocaleLowerCase('tr-TR');
      if (!rule.rx.test(low)) continue;
      const posBonus = rule.sceneId === 'shield_lock_rules' ? (i / Math.max(1, scenes.length)) * 12 : 0;
      const priBonus = rule.priorityBonusRx && rule.priorityBonusRx.test(low) ? 25 : 0;
      const scScore = rule.score + posBonus + priBonus;
      if (scScore > bestMatchScore) {
        bestMatchScore = scScore;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const sc = scenes[bestIdx];
      const built = buildCustomScenePropsForText(rule.sceneId, sc.scriptExcerpt || '', { lang });
      sc.template = 'custom_scene';
      sc.props = { ...built, _lockedPass1: true };
      sc.aiReason = isTr
        ? `Global Pass 1 semantik kilidi (${rule.sceneId})`
        : `Global Pass 1 semantic lock (${rule.sceneId})`;
      claimedSceneIndices.add(bestIdx);
      claimedSceneIds.add(rule.sceneId);
      lockedPass1Indices.add(bestIdx);
    }
  }
  return lockedPass1Indices;
}

function detectAndAssignNumberedSteps(scenes, { lang = 'en', tone = 'documentary' } = {}) {
  if (tone === 'story' || !Array.isArray(scenes) || scenes.length < 2) return new Set();
  const isTr = lang === 'tr';
  const lockedIndices = new Set();

  let i = 0;
  while (i < scenes.length) {
    const first = parseStepOpener(scenes[i]?.scriptExcerpt);
    if (!first || first.step !== 1) {
      i++;
      continue;
    }
    const seq = [{ idx: i, step: 1, body: first.body }];
    let expected = 2;
    let lastIdx = i;
    // V3.8.1: Spaced window (gap <= 5 scenes) so multi-sentence explanations between 1/2/3 still lock the full series!
    for (let j = i + 1; j < scenes.length && j <= lastIdx + 5; j++) {
      const hit = parseStepOpener(scenes[j]?.scriptExcerpt);
      if (hit && hit.step === expected) {
        seq.push({ idx: j, step: expected, body: hit.body });
        lastIdx = j;
        expected++;
      }
    }
    if (seq.length >= 2) {
      const totalSteps = seq.length;
      const prevTitles = [];
      for (const item of seq) {
        const cleanTitle = cleanMidSentenceFragment(item.body, { lang, maxWords: 7, maxChars: 54 });
        const cleanSub =
          item.body.length > cleanTitle.length + 10
            ? cleanMidSentenceFragment(item.body, { lang, maxWords: 12, maxChars: 88 })
            : '';
        scenes[item.idx].template = 'custom_scene';
        scenes[item.idx].props = {
          ...(scenes[item.idx].props || {}),
          sceneId: 'numbered_step_card',
          stepIndex: item.step,
          totalSteps,
          title: cleanTitle,
          subtitle: cleanSub !== cleanTitle ? cleanSub : '',
          prevSteps: [...prevTitles],
          badgeText: isTr ? `ADIM ${item.step}/${totalSteps}` : `STEP ${item.step}/${totalSteps}`,
          caption: '',
          hatchWipe: item.step === 1 ? 'in' : 'none',
          _lockedStepSequence: true,
        };
        scenes[item.idx].aiReason = isTr
          ? `Otomatik 1-2-3 adım algılandı (${item.step}/${totalSteps})`
          : `Auto 1-2-3 step sequence (${item.step}/${totalSteps})`;
        prevTitles.push(cleanTitle);
        lockedIndices.add(item.idx);
      }
      i = lastIdx + 1;
    } else {
      i++;
    }
  }
  return lockedIndices;
}

function enforceDirectorGuardrails(
  plannedScenes,
  evalsByIndex = [],
  { fullScript = '', lang = 'en', density = 'full', tone = 'documentary', illustrativeMix = 'balanced', themePolicy = 'act_blocks', autoMascot = false } = {}
) {
  const isTr = lang === 'tr';
  const safeDensity = normalizeDensity(density);
  const safeTone = tone === 'story' || tone === 'investigative' ? tone : 'documentary';
  const safeMix = normalizeIllustrativeMix(illustrativeMix, safeTone);
  const safeThemePolicy = normalizeThemePolicy(themePolicy);
  const total = plannedScenes.length;
  if (total === 0) return [];
  const totalDurSec = plannedScenes.reduce(
    (acc, s) => acc + Math.max(0, Number(s.durationSec) || Number(s.endSec || 0) - Number(s.startSec || 0)),
    0
  );
  const isShortVideo = totalDurSec > 0 && totalDurSec < 90;
  const isUnderEightMin = totalDurSec === 0 || totalDurSec < 480;

  const bounds = getDensityBounds(total, safeDensity);
  const maxHeadlines = safeDensity === 'full' ? Math.max(3, Math.ceil(total * 0.28)) : Math.min(2, Math.max(1, Math.floor(Math.max(3, bounds.target) * 0.34)));

  // Step 1: Sanitize & enforce strict grounding while preserving exact sceneIndex + normalized scriptExcerpt
  const sanitized = plannedScenes.map((sc, idx) => {
    const excerpt = normalizeEditorialText(sc.scriptExcerpt || '');
    const prevExcerpt = idx > 0 ? normalizeEditorialText(plannedScenes[idx - 1]?.scriptExcerpt || '') : '';
    const localEval = evalsByIndex[idx] || null;

    let { template, props, overrideReason } = sanitizeTemplateProps(sc.template, sc.props, excerpt, {
      fullScript,
      localEval,
      tone: safeTone,
      lang,
    });

    const groundCheck = isSceneGroundedInContext(template, props, excerpt, prevExcerpt);
    if (!groundCheck.ok) {
      const groundedAlt = (localEval?.candidates || []).find((c) => isSceneGroundedInContext(c.template, c.props, excerpt, prevExcerpt).ok);
      if (groundedAlt) {
        template = groundedAlt.template;
        props = { ...groundedAlt.props };
        overrideReason = isTr ? `Sıkı bağlam kontrolü → ${groundedAlt.aiReason}` : `Strict grounding → ${groundedAlt.aiReason}`;
      } else if (excerpt) {
        template = 'kinetic_beat';
        props = buildGroundedKineticBeat(excerpt);
        overrideReason = isTr ? 'Sıkı bağlam kontrolü → Kinetik Tipografi' : 'Strict grounding → Kinetic Beat';
      } else {
        template = 'broll_placeholder';
        props = {};
      }
    }

    const aiReason = overrideReason || String(sc.aiReason || '').trim();
    const brollHint =
      template === 'broll_placeholder'
        ? String(sc.brollHint || '').trim() || localEval?.brollHint || generateBrollHint(excerpt, { lang })
        : '';

    return {
      ...sc,
      sceneIndex: Number.isInteger(sc.sceneIndex) ? sc.sceneIndex : idx,
      scriptExcerpt: excerpt,
      template,
      props: template === 'broll_placeholder' ? {} : props,
      aiReason:
        aiReason ||
        (template === 'broll_placeholder'
          ? localEval?.placeholderReason || (isTr ? 'Anlatım sahnesi → CapCut B-Roll' : 'Storytelling beat → CapCut B-roll')
          : isTr
            ? 'AI Yönetmen seçimi'
            : 'AI Director pick'),
      brollHint,
      _priorityScore: Number(sc._priorityScore ?? localEval?.best?.score ?? 72),
    };
  });

  // Step 2: Prevent repeated hero metrics across unrelated scenes
  const seenHeroMetrics = new Set();
  for (let i = 0; i < sanitized.length; i++) {
    const sc = sanitized[i];
    if (sc.template === 'broll_placeholder') continue;
    if (['rolling_counter', 'progress_meter', 'stat_grid', 'bar_chart'].includes(sc.template)) {
      const shown = collectPropsNumericValues(sc.template, sc.props);
      const selfMetrics = new Set(extractMetricsFromSentence(sc.scriptExcerpt).map((m) => m.toValue));
      const allAlreadyShown = shown.length > 0 && shown.every((x) => seenHeroMetrics.has(x.key));
      const missingInSelf = shown.length > 0 && shown.every((x) => !selfMetrics.has(x.val));
      if (allAlreadyShown || (missingInSelf && seenHeroMetrics.size > 0)) {
        sc.template = 'kinetic_beat';
        sc.props = buildGroundedKineticBeat(sc.scriptExcerpt);
        sc.aiReason = isTr ? 'Tekrar eden metrik önlendi → Kinetik Tipografi' : 'Metric repeat avoided → Kinetic Beat';
      } else {
        shown.forEach((x) => seenHeroMetrics.add(x.key));
      }
    }
  }

  // Step 3: Opening hook (00:00) & closing punch
  if (sanitized[0] && sanitized[0].template === 'broll_placeholder' && sanitized[0].scriptExcerpt) {
    const pick = evalsByIndex[0]?.best;
    sanitized[0].template = pick ? pick.template : 'kinetic_beat';
    sanitized[0].props = pick ? { ...pick.props } : buildGroundedKineticBeat(sanitized[0].scriptExcerpt);
    sanitized[0].brollHint = '';
    sanitized[0]._priorityScore = 115;
  }
  const lastIdx = sanitized.length - 1;
  if (lastIdx >= 2 && sanitized[lastIdx].scriptExcerpt && sanitized[lastIdx].template === 'broll_placeholder') {
    sanitized[lastIdx].template = 'headline_card';
    sanitized[lastIdx].props = buildHeadlineCardForSentence(sanitized[lastIdx].scriptExcerpt, { badge: 'OUTRO' });
    sanitized[lastIdx].brollHint = '';
    sanitized[lastIdx]._priorityScore = 108;
  }

  // Step 4: Match Density Target ('full' = 100%, 'high' = ~75%, 'balanced' = ~45%)
  const usageCounts = new Map();
  sanitized.forEach((s) => {
    if (s.template !== 'broll_placeholder') usageCounts.set(s.template, (usageCounts.get(s.template) || 0) + 1);
  });

  if (safeDensity === 'full') {
    for (let i = 0; i < sanitized.length; i++) {
      if (sanitized[i].template === 'broll_placeholder') {
        const pick = pickGroundedCooldownSafeGraphic(sanitized, i, evalsByIndex[i], {
          usageCounts,
          maxHeadlines,
          seenHeroMetrics,
          lang,
        });
        sanitized[i].template = pick.template;
        sanitized[i].props = pick.props;
        sanitized[i].aiReason = pick.aiReason;
        sanitized[i].brollHint = '';
        usageCounts.set(pick.template, (usageCounts.get(pick.template) || 0) + 1);
      }
    }
  } else {
    const graphicIndices = sanitized
      .map((s, idx) => ({ idx, score: s._priorityScore, tpl: s.template }))
      .filter((x) => x.tpl !== 'broll_placeholder');
    if (graphicIndices.length > bounds.max) {
      graphicIndices.sort((a, b) => b.score - a.score);
      const keepSet = new Set(graphicIndices.slice(0, bounds.target).map((x) => x.idx));
      sanitized.forEach((s, idx) => {
        if (s.template !== 'broll_placeholder' && !keepSet.has(idx)) {
          usageCounts.set(s.template, Math.max(0, (usageCounts.get(s.template) || 1) - 1));
          s.template = 'broll_placeholder';
          s.props = {};
          s.aiReason = isTr ? 'Yoğunluk dengesi → CapCut B-Roll' : 'Visual density balance → CapCut B-roll';
          s.brollHint = evalsByIndex[idx]?.brollHint || generateBrollHint(s.scriptExcerpt, { lang });
        }
      });
    }

    let currentGfxCount = sanitized.filter((s) => s.template !== 'broll_placeholder').length;
    if (currentGfxCount < bounds.min) {
      const brollRanked = sanitized
        .map((s, idx) => ({ idx, score: evalsByIndex[idx]?.best?.score ?? 50 }))
        .filter((x) => sanitized[x.idx].template === 'broll_placeholder')
        .sort((a, b) => b.score - a.score);
      for (const b of brollRanked) {
        if (currentGfxCount >= bounds.target) break;
        const pick = pickGroundedCooldownSafeGraphic(sanitized, b.idx, evalsByIndex[b.idx], {
          usageCounts,
          maxHeadlines,
          seenHeroMetrics,
          lang,
        });
        sanitized[b.idx].template = pick.template;
        sanitized[b.idx].props = pick.props;
        sanitized[b.idx].aiReason = pick.aiReason;
        sanitized[b.idx].brollHint = '';
        usageCounts.set(pick.template, (usageCounts.get(pick.template) || 0) + 1);
        currentGfxCount++;
      }
    }
  }

  // Step 5: STRICT TEMPLATE COOLDOWN = 3 (Hard Code-Level Enforcement across entire timeline!)
  const sweepUsage = new Map();
  for (let i = 0; i < sanitized.length; i++) {
    const cur = sanitized[i];
    if (cur.template === 'broll_placeholder') continue;
    if (!isCooldownSafe(sanitized, i, cur.template, TEMPLATE_COOLDOWN)) {
      const pick = pickGroundedCooldownSafeGraphic(sanitized, i, evalsByIndex[i], {
        usageCounts: sweepUsage,
        maxHeadlines,
        seenHeroMetrics,
        lang,
      });
      cur.template = pick.template;
      cur.props = pick.props;
      cur.aiReason = isTr ? `${pick.aiReason} (soğuma=3)` : `${pick.aiReason} (cooldown=3)`;
    }
    sweepUsage.set(cur.template, (sweepUsage.get(cur.template) || 0) + 1);
  }

  // Step 5B: Global Post-Chunk 2-Pass Semantic Lock, Illustrative Mix Balance, Strict Genre Lock, Hard Cooldown & Auto 1-2-3 Steps (V3.8)
  const lockedStepIndices = detectAndAssignNumberedSteps(sanitized, { lang, tone: safeTone });
  const lockedPass1Indices = applyGlobalPass1SemanticLock(sanitized, lockedStepIndices, { lang, tone: safeTone });
  const allLockedIndices = new Set([...lockedStepIndices, ...lockedPass1Indices]);
  {
    const nonBrollIndices = sanitized
      .map((s, idx) => ({ idx, s }))
      .filter(({ s }) => s.template !== 'broll_placeholder');
    const gfxTotal = nonBrollIndices.length;
    const isStrictDocTone = safeTone === 'investigative' || safeTone === 'documentary';
    const poolCap = safeTone === 'story' ? STORY_CUSTOM_SCENE_IDS.length : DOC_CUSTOM_SCENE_IDS.length;
    const rawTarget =
      safeMix === 'story_heavy'
        ? Math.min(isUnderEightMin ? poolCap : gfxTotal, Math.max(allLockedIndices.size, Math.round(gfxTotal * 0.62)))
        : safeMix === 'balanced'
          ? Math.min(isUnderEightMin ? poolCap : gfxTotal, Math.max(allLockedIndices.size, gfxTotal >= 3 ? Math.round(gfxTotal * 0.42) : 0))
          : Math.min(Math.max(1, allLockedIndices.size), gfxTotal);
    const minTarget =
      safeMix === 'story_heavy'
        ? Math.min(isUnderEightMin ? poolCap : gfxTotal, gfxTotal >= 8 ? Math.max(5, Math.round(gfxTotal * 0.55)) : Math.max(1, Math.round(gfxTotal * 0.55)))
        : safeMix === 'balanced'
          ? Math.min(isUnderEightMin ? poolCap : gfxTotal, gfxTotal >= 5 ? Math.max(2, Math.round(gfxTotal * 0.25)) : gfxTotal >= 3 ? 1 : 0)
          : 0;
    const maxAllowed = Math.max(
      allLockedIndices.size,
      safeMix === 'story_heavy'
        ? Math.min(isUnderEightMin ? poolCap + lockedStepIndices.size : gfxTotal, Math.max(minTarget, Math.ceil(gfxTotal * 0.72)))
        : safeMix === 'balanced'
          ? Math.min(isUnderEightMin ? poolCap + lockedStepIndices.size : gfxTotal, Math.max(minTarget, Math.ceil(gfxTotal * 0.56)))
          : Math.max(2, allLockedIndices.size)
    );

    // 1) If too many custom_scenes for the selected mix, downgrade excess (NEVER downgrade Pass 1 locks or 1-2-3 steps!)
    let currentCustom = sanitized.filter((s) => s.template === 'custom_scene');
    if (currentCustom.length > maxAllowed) {
      const scored = sanitized
        .map((s, idx) => ({
          idx,
          locked: allLockedIndices.has(idx),
          score: allLockedIndices.has(idx)
            ? 9999
            : pickCustomSceneForText(s.scriptExcerpt, { lang, tone: safeTone })?.score || 50,
        }))
        .filter((x) => sanitized[x.idx].template === 'custom_scene')
        .sort((a, b) => b.score - a.score);
      const keepSet = new Set(scored.slice(0, maxAllowed).map((x) => x.idx));
      for (const item of scored) {
        if (!item.locked && !keepSet.has(item.idx)) {
          const pick = pickGroundedCooldownSafeGraphic(sanitized, item.idx, evalsByIndex[item.idx], {
            usageCounts: sweepUsage,
            maxHeadlines,
            seenHeroMetrics,
            lang,
          });
          sanitized[item.idx].template = pick.template;
          sanitized[item.idx].props = pick.props;
          sanitized[item.idx].aiReason = pick.aiReason;
        }
      }
    }

    // 2) Ensure no more than 2 consecutive unlocked custom_scene cards (NEVER break locked Pass 1 or 1-2-3 steps!)
    for (let i = 2; i < sanitized.length; i++) {
      if (allLockedIndices.has(i)) continue;
      if (
        sanitized[i].template === 'custom_scene' &&
        sanitized[i - 1].template === 'custom_scene' &&
        sanitized[i - 2].template === 'custom_scene' &&
        !lockedStepIndices.has(i - 1)
      ) {
        const pick = pickGroundedCooldownSafeGraphic(sanitized, i, evalsByIndex[i], {
          usageCounts: sweepUsage,
          maxHeadlines,
          seenHeroMetrics,
          lang,
        });
        sanitized[i].template = pick.template;
        sanitized[i].props = pick.props;
        sanitized[i].aiReason = isTr ? `${pick.aiReason} (nefes kartı)` : `${pick.aiReason} (breathing beat)`;
      }
    }

    // 3) Promote top semantic candidates to custom_scene until reaching minTarget / rawTarget (excluding reserved Pass 1 IDs!)
    let customCount = sanitized.filter((s) => s.template === 'custom_scene').length;
    if (customCount < minTarget) {
      const usedNow = new Set([
        ...sanitized.filter((s) => s.template === 'custom_scene').map((s) => s.props?.sceneId).filter(Boolean),
        ...(isStrictDocTone ? PASS1_RESERVED_TOPIC_SCENES : []),
      ]);
      const promotable = sanitized
        .map((s, idx) => {
          if (s.template === 'custom_scene' || s.template === 'broll_placeholder' || allLockedIndices.has(idx)) return null;
          const isDataHero = ['rolling_counter', 'bar_chart', 'stat_grid', 'line_chart', 'progress_meter', 'code_window', 'claim_autopsy', 'document_forensics', 'evidence_board'].includes(s.template);
          if (isDataHero && safeMix !== 'story_heavy') return null;
          const match = pickCustomSceneForText(s.scriptExcerpt, {
            lang,
            tone: safeTone,
            usedIds: usedNow,
            shortVideo: isUnderEightMin,
          });
          if (!match) return null;
          if (safeMix === 'balanced' && !match.hit) return null;
          const bonus = isDataHero ? -18 : 0;
          return { idx, match, score: match.score + bonus };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score);

      for (const cand of promotable) {
        if (customCount >= rawTarget) break;
        const i = cand.idx;
        const prev1 = i > 0 && sanitized[i - 1].template === 'custom_scene';
        const prev2 = i > 1 && sanitized[i - 2].template === 'custom_scene';
        const next1 = i + 1 < sanitized.length && sanitized[i + 1].template === 'custom_scene';
        const next2 = i + 2 < sanitized.length && sanitized[i + 2].template === 'custom_scene';
        if ((prev1 && prev2) || (prev1 && next1) || (next1 && next2)) continue;

        const prevSceneId = i > 0 && sanitized[i - 1].template === 'custom_scene' ? sanitized[i - 1].props?.sceneId || '' : '';
        const freshPick = pickCustomSceneForText(sanitized[i].scriptExcerpt, {
          lang,
          tone: safeTone,
          usedIds: usedNow,
          lastSceneId: prevSceneId,
          shortVideo: isUnderEightMin,
        });
        if (!freshPick) continue;
        if (isUnderEightMin && usedNow.has(freshPick.sceneId)) continue;

        sanitized[i].template = 'custom_scene';
        sanitized[i].props = { ...freshPick.props };
        sanitized[i].aiReason = isTr
          ? `El çizimi illüstrasyon (${freshPick.sceneId})`
          : `Hand-drawn illustrative scene (${freshPick.sceneId})`;
        usedNow.add(freshPick.sceneId);
        customCount++;
      }
    }

    // 4) V4.4 Hard Cooldown (gap >= 8 scenes, max 2 per episode, triangle_scam_diagram <= 1), Strict Topic & Genre Locks:
    const sceneUseIndices = new Map();
    const usedIdsFinal = new Set();
    let lastCustomId = '';
    let layerPeelCount = 0;

    const canUseSceneIdAt = (sid, sceneIdx, isLockedStep) => {
      if (!ALLOWED_CUSTOM_SCENE_IDS.has(sid)) return false;
      if (isStrictDocTone && STORY_ONLY_SCENE_IDS.has(sid)) return false;
      if (safeTone === 'story' && !STORY_ONLY_SCENE_IDS.has(sid)) return false;
      if (sid === 'numbered_step_card') return Boolean(isLockedStep);
      if (sid === 'timeline_chapter_stamp') return Boolean(isLockedStep);
      if (sid === lastCustomId) return false;
      const usedIdxs = sceneUseIndices.get(sid) || [];
      if ((sid === 'triangle_scam_diagram' || sid === 'iceberg_hidden_layers') && usedIdxs.length >= 1) return false;
      // Preserve V3.8 <8min single-use lock on Pack A/B/C topic-specific scenes; allow up to 2 uses (with >=8 scene gap) for universal Pack D & Pack E!
      if (isUnderEightMin && !UNIVERSAL_HIGH_IMPACT_SET.has(sid) && usedIdxs.length >= 1) return false;
      if (usedIdxs.length >= 2) return false;
      if (usedIdxs.some((prevIdx) => Math.abs(sceneIdx - prevIdx) < CUSTOM_SCENE_COOLDOWN)) return false;
      return true;
    };

    // Global cap on layer_peel (depth_layers <= 1 on < 8 min!)
    for (let i = 0; i < sanitized.length; i++) {
      const sc = sanitized[i];
      if (sc.template === 'layer_peel') {
        layerPeelCount++;
        if (isUnderEightMin && layerPeelCount > 1) {
          sc.template = 'kinetic_beat';
          sc.props = buildGroundedKineticBeat(sc.scriptExcerpt || '');
          sc.aiReason = isTr ? 'Katman limiti (maks 1) → Kinetik Tipografi' : 'Layer Peel cap (max 1) → Kinetic Beat';
        }
      }
    }

    for (let i = 0; i < sanitized.length; i++) {
      const sc = sanitized[i];
      if (sc.template !== 'custom_scene') continue;
      let sid = String(sc.props?.sceneId || '').trim();
      const curStartSec = Number(sc.startSec) || i * 5;
      const isLockedStep =
        lockedStepIndices.has(i) ||
        Boolean(sc.props?._lockedStepSequence) ||
        (sid === 'timeline_chapter_stamp' && Boolean(sc.props?._lockedPass1));

      if (!canUseSceneIdAt(sid, i, isLockedStep)) {
        const blockedIds = new Set(isStrictDocTone ? PASS1_RESERVED_TOPIC_SCENES : []);
        for (const id of ALLOWED_CUSTOM_SCENE_IDS) {
          if (!canUseSceneIdAt(id, i, false)) blockedIds.add(id);
        }
        const alt = pickCustomSceneForText(sc.scriptExcerpt, {
          lang,
          tone: safeTone,
          usedIds: blockedIds,
          lastSceneId: lastCustomId,
          shortVideo: true,
        });
        if (alt && canUseSceneIdAt(alt.sceneId, i, false)) {
          sid = alt.sceneId;
          sc.props = { ...alt.props, caption: sc.props?.caption || alt.props.caption };
        } else {
          const pick = pickGroundedCooldownSafeGraphic(sanitized, i, evalsByIndex[i], {
            usageCounts: sweepUsage,
            maxHeadlines,
            seenHeroMetrics,
            lang,
          });
          sc.template = pick.template;
          sc.props = pick.props;
          sc.aiReason = pick.aiReason;
          continue;
        }
      }

      if (!isLockedStep) {
        const usedIdxs = sceneUseIndices.get(sid) || [];
        usedIdxs.push(i);
        sceneUseIndices.set(sid, usedIdxs);
        usedIdsFinal.add(sid);
      }
      lastCustomId = sid;
    }

    // 5) Step 5C — V3.8 Pass 2 Isolated Neutral Filler Pool & Visual Rhythm Rule:
    //    AT MOST 2 CONSECUTIVE PLAIN TEXT CARDS. 3rd consecutive MUST become a visual from NEUTRAL_FILLER_SCENES
    //    or grounded diagram — NEVER stealing Pass 1 reserved topic scenes and NEVER exceeding layer_peel <= 1!
    let plainRun = 0;
    let neutralCursor = 0;
    for (let i = 0; i < sanitized.length; i++) {
      const sc = sanitized[i];
      if (sc.template === 'broll_placeholder') {
        plainRun = 0;
        continue;
      }
      if (!PLAIN_TEXT_TEMPLATES.has(sc.template)) {
        plainRun = 0;
        continue;
      }
      plainRun++;
      if (plainRun >= 3) {
        const curStartSec = Number(sc.startSec) || i * 5;
        // First try an unused visual diagram/data candidate from localEval (respecting layer_peel <= 1!)
        const visualCand = (evalsByIndex[i]?.candidates || []).find(
          (c) =>
            c.template !== 'broll_placeholder' &&
            c.template !== 'custom_scene' &&
            !PLAIN_TEXT_TEMPLATES.has(c.template) &&
            !(c.template === 'layer_peel' && isUnderEightMin && layerPeelCount >= 1) &&
            isCooldownSafe(sanitized, i, c.template) &&
            isSceneGroundedInContext(c.template, c.props, sc.scriptExcerpt, i > 0 ? sanitized[i - 1]?.scriptExcerpt : '').ok
        );
        if (visualCand) {
          sc.template = visualCand.template;
          sc.props = { ...visualCand.props };
          if (visualCand.template === 'layer_peel') layerPeelCount++;
          sc.aiReason = isTr
            ? `${visualCand.aiReason} (görsel ritim)`
            : `${visualCand.aiReason} (visual rhythm)`;
          plainRun = 0;
          continue;
        }

        // Pass 2 Isolated Neutral Filler Pool: pick an unused neutral documentary scene (NEVER Pass 1 topic scenes!)
        if (isStrictDocTone) {
          const lowEx = normalizeEditorialText(sc.scriptExcerpt || '').toLocaleLowerCase('tr-TR');
          if (
            /tarayıcı|link|arka\s+plan|sunucu|banka|sistem|akış/iu.test(lowEx) &&
            deriveCloudPipelineStagesFromText(sc.scriptExcerpt || '', lang) &&
            canUseSceneIdAt('cloud_pipeline', i, false)
          ) {
            sc.template = 'custom_scene';
            sc.props = buildCustomScenePropsForText('cloud_pipeline', sc.scriptExcerpt || '', { lang });
            sc.aiReason = isTr ? 'Pass 2 bağlamlı akış → cloud_pipeline' : 'Pass 2 contextual flow → cloud_pipeline';
            const usedIdxs = sceneUseIndices.get('cloud_pipeline') || [];
            usedIdxs.push(i);
            sceneUseIndices.set('cloud_pipeline', usedIdxs);
            usedIdsFinal.add('cloud_pipeline');
            lastCustomId = 'cloud_pipeline';
            plainRun = 0;
            continue;
          }
          let chosenNeutral = null;
          for (let offset = 0; offset < NEUTRAL_FILLER_SCENES.length; offset++) {
            const candId = NEUTRAL_FILLER_SCENES[(neutralCursor + offset) % NEUTRAL_FILLER_SCENES.length];
            if (candId === 'evidence_board') {
              if (isCooldownSafe(sanitized, i, 'evidence_board', 6)) {
                chosenNeutral = 'evidence_board';
                neutralCursor = (neutralCursor + offset + 1) % NEUTRAL_FILLER_SCENES.length;
                break;
              }
              continue;
            }
            if (candId === 'pros_cons_matrix' && !/(?:^|[^\p{L}\p{N}])(?:ama|oysa|fakat|ancak|yerine|karşısında|but|however|whereas|instead)(?=$|[^\p{L}\p{N}])/iu.test(sc.scriptExcerpt || '')) continue;
            if (!PASS1_RESERVED_TOPIC_SCENES.has(candId) && canUseSceneIdAt(candId, i, false)) {
              const testProps = buildCustomScenePropsForText(candId, sc.scriptExcerpt || '', { lang });
              const semOk = validateSceneSemantics(
                { template: 'custom_scene', props: testProps },
                sc.scriptExcerpt || '',
                sanitized,
                i,
                { lang, fullScript }
              ).ok;
              if (!semOk) continue;
              chosenNeutral = candId;
              neutralCursor = (neutralCursor + offset + 1) % NEUTRAL_FILLER_SCENES.length;
              break;
            }
          }
          if (chosenNeutral === 'evidence_board') {
            sc.template = 'evidence_board';
            sc.props = buildGroundedEvidenceBoard(sc.scriptExcerpt || '', lang);
            sc.aiReason = isTr ? 'Pass 2 nötr görsel ritim → evidence_board' : 'Pass 2 neutral visual rhythm → evidence_board';
            plainRun = 0;
            continue;
          }
          if (chosenNeutral) {
            sc.template = 'custom_scene';
            sc.props = buildCustomScenePropsForText(chosenNeutral, sc.scriptExcerpt || '', { lang });
            sc.aiReason = isTr
              ? `Pass 2 nötr görsel ritim → ${chosenNeutral}`
              : `Pass 2 neutral visual rhythm → ${chosenNeutral}`;
            const usedIdxs = sceneUseIndices.get(chosenNeutral) || [];
            usedIdxs.push(i);
            sceneUseIndices.set(chosenNeutral, usedIdxs);
            usedIdsFinal.add(chosenNeutral);
            lastCustomId = chosenNeutral;
            plainRun = 0;
            continue;
          }
        }

        // Story / pool-exhausted safe fallback: NEVER use verdict_stamp_card (KANITLANDI) on generic/outro/bridge scenes!
        if (safeTone === 'story') {
          sc.template = 'quote_card';
          sc.props = buildGroundedQuoteCard(sc.scriptExcerpt || '');
          sc.aiReason = isTr ? 'Görsel ritim → Alıntı Kartı' : 'Visual rhythm → Quote Card';
        } else {
          sc.template = i % 2 === 0 ? 'kinetic_beat' : 'quote_card';
          sc.props =
            sc.template === 'quote_card'
              ? buildGroundedQuoteCard(sc.scriptExcerpt || '')
              : buildGroundedKineticBeat(sc.scriptExcerpt || '');
          sc.aiReason = isTr ? 'Görsel ritim → Çerçevesiz Editoryal Kart' : 'Visual rhythm → Frameless Editorial Card';
        }
        plainRun = 0;
      }
    }

    // 5B) V4.0.2 Final Director Safety Sweep:
    //     - NEVER leave verdict_stamp_card on the last 2 closing scenes, outro/CTA lines, <=4 word bridges, or fragments!
    //     - NEVER leave finance/countdown/generic decision_branch/short magnifier on mismatched scenes!
    //     - Enforce sms_phishing_hook <= 1 on < 8 min videos!
    let smsPhishSeen = 0;
    let icebergSeen = 0;
    for (let i = 0; i < sanitized.length; i++) {
      const sc = sanitized[i];
      if (!sc) continue;
      const ex = sc.scriptExcerpt || '';

      // V4.5 core template strict topic locks (social_toast / document_forensics / evidence_board / browser_card)
      if (sc.template === 'social_toast' && !isSmsOrMessagingContext(ex)) {
        sc.template = 'kinetic_beat';
        sc.props = buildGroundedKineticBeat(ex);
        sc.aiReason = isTr ? 'V4.5 SMS/bildirim kilidi → Kinetik Tipografi' : 'V4.5 SMS/alert guard → Kinetic Beat';
        continue;
      }
      if (sc.template === 'document_forensics' && !isDocumentForensicsContext(ex)) {
        sc.template = 'kinetic_beat';
        sc.props = buildGroundedKineticBeat(ex);
        sc.aiReason = isTr ? 'V4.5 belge kilidi (<5 kelime) → Kinetik Tipografi' : 'V4.5 document guard → Kinetic Beat';
        continue;
      }
      if (sc.template === 'evidence_board' && !hasEnoughEvidenceBoardDetail(ex)) {
        sc.template = 'kinetic_beat';
        sc.props = buildGroundedKineticBeat(ex);
        sc.aiReason = isTr ? 'V4.5 kanıt panosu kilidi → Kinetik Tipografi' : 'V4.5 evidence board guard → Kinetic Beat';
        continue;
      }

      if (sc.template !== 'custom_scene') continue;
      const sid = String(sc.props?.sceneId || '').trim();

      let mustReplace = false;
      if (sid === 'leaking_pipe_money' && (i === 0 || !/(?:maaş|brüt|net\s+gelir|vergi\s+kesinti|bütçe|fatura|abonelik\s+gider|salary|gross.*net|tax\s+deduction|budget\s+leak)/iu.test(ex))) {
        mustReplace = true;
      } else if (sid === 'iceberg_hidden_layers') {
        icebergSeen++;
        if (icebergSeen > 1 || !isIcebergContext(ex)) mustReplace = true;
      } else if (URL_WEB_ONLY_SCENE_IDS.has(sid) && !isUrlOrWebContext(ex)) {
        mustReplace = true;
      } else if (SMS_MSG_ONLY_SCENE_IDS.has(sid) && !isSmsOrMessagingContext(ex)) {
        mustReplace = true;
      } else if (sid === 'verdict_stamp_card' && (isForbiddenVerdictScene(ex, i, sanitized.length) || !isClaimDebunkContext(ex))) {
        mustReplace = true;
      } else if (sid === 'magnifying_glass_scan' && !hasEnoughMagnifierDetail(ex)) {
        mustReplace = true;
      } else if (FINANCE_ONLY_SCENE_IDS.has(sid) && !isFinanceSceneContext(ex)) {
        mustReplace = true;
      } else if (sid === 'urgency_countdown' && !isUrgencySceneContext(ex)) {
        mustReplace = true;
      } else if (sid === 'decision_branch' && !sc.props?.leftDesc && !deriveDecisionBranchFromText(ex, lang)) {
        mustReplace = true;
      } else if (sid === 'sms_phishing_hook' || sid === 'phishing_hook') {
        smsPhishSeen++;
        if (smsPhishSeen > 1) {
          const altId = !usedIdsFinal.has('database_leak_grid') && /veri|numara|taban|sız/iu.test(ex)
            ? 'database_leak_grid'
            : !usedIdsFinal.has('sms_thread_spoof') && /sms|mesaj|kargo|bildirim/iu.test(ex)
              ? 'sms_thread_spoof'
              : null;
          if (altId) {
            sc.props = buildCustomScenePropsForText(altId, ex, { lang });
            usedIdsFinal.add(altId);
            sc.aiReason = isTr ? `Tekil kanca limiti (<= 1) → ${altId}` : `Single phishing hook cap (<= 1) → ${altId}`;
            continue;
          }
          sc.template = 'quote_card';
          sc.props = buildGroundedQuoteCard(ex);
          sc.aiReason = isTr ? 'Tekil kanca limiti (<= 1) → Alıntı Kartı' : 'Single phishing hook cap (<= 1) → Quote Card';
          continue;
        }
      }

      if (mustReplace) {
        sc.template = 'kinetic_beat';
        sc.props = buildGroundedKineticBeat(ex);
        sc.aiReason = isTr
          ? `V4.0.2 konu/kapanış kilidi (${sid} elendi) → Kinetik Tipografi`
          : `V4.0.2 topic/outro guard (${sid} removed) → Kinetic Beat`;
      }
    }

    // 5E) V4.5 Authoritative Max-1 Consecutive kinetic_beat Lock & 80-85% Rich Infographic Density (Pack E + Pack D):
    //     Upgrades 2nd consecutive kinetic_beat / 3rd consecutive plain text AND keeps kinetic_beat <= 20% in full documentary mode!
    const V44_VISUAL_UPGRADE_POOL = [
      'evidence_board',
      ...PACK_E_SCENE_IDS,
      ...PACK_D_SCENE_IDS,
      'redacted_dossier',
      'contract_clause_zoom',
      'pros_cons_matrix',
      'magnifying_glass_scan',
    ];
    let finalPlainRun = 0;
    let kineticRun = 0;
    let upgradeCursor = 0;
    const pickV44VisualForScene = (idx) => {
      const sc = sanitized[idx];
      const ex = sc.scriptExcerpt || '';
      const low = normalizeEditorialText(ex).toLocaleLowerCase('tr-TR');
      // 1) Contextual Pack E + Pack D + Pack C match respecting cooldown >= 8 and strict topic locks
      const contextualCandidates = [];
      if (/tck|madde|kanun|hapis|yıldan|ceza\s+kanunu|yaptırım|vergi\s+ceza/iu.test(low)) contextualCandidates.push('legal_article_card');
      if (/bloke|dondur|hesap\s+hareket|masak|şüpheli\s+işlem/iu.test(low)) contextualCandidates.push('bank_ledger_freeze');
      if (/kural|korunma|asla|önlem|dikkat|yapma/iu.test(low)) contextualCandidates.push('checklist_shield_rules', 'warning_rule_callout');
      if (/terazi|küçük.*büyük|kazanç.*bedel|birkaç\s+bin.*hapis/iu.test(low)) contextualCandidates.push('versus_balance_scale', 'cost_vs_penalty_bars');
      if (/yüzde|%|oran|olasılık/iu.test(low)) contextualCandidates.push('percentage_donut_gauge');
      if (/aciliyet|panik|korku|kolay\s+kazanç|psikoloji|manipülasyon|baskı/iu.test(low)) contextualCandidates.push('psych_trigger_meter');
      if (/önce.*sonra|dönüş|değiş|artık/iu.test(low)) contextualCandidates.push('before_after_state');
      if (/zayıf\s+halka|zincir|kırıl|tek\s+sorumlu|ilk\s+hesap/iu.test(low)) contextualCandidates.push('chain_weakest_link');
      if (/tek\s+muhatap|açık\s+hedef|yakalanan|gizlen|iz\s+bırak/iu.test(low)) contextualCandidates.push('alert_radar_pulse', 'shadow_actor_hierarchy');
      if (/ilan|vaat|diyor|dedi|söylüyor|sözde/iu.test(low)) contextualCandidates.push('quote_verdict_spotlight');
      if (/adım|aşama|dakika|saat|süreç/iu.test(low)) contextualCandidates.push('timeline_horizontal_steps', 'evidence_timeline_grid');
      if (/bloke|kara\s+liste|masak|vergi|icra|haciz|zincirleme|yaptırım/iu.test(low)) contextualCandidates.push('consequence_cascade');
      if (/ıslak\s+imza|tc\s+kimlik|dekont|kamera|ip\s+adresi|delil|kanıt|savcı/iu.test(low)) contextualCandidates.push('spotlight_dossier_profile');
      if (/sanılanın|aslında|oysa|aksine|yalan|gerçekte|masum/iu.test(low)) contextualCandidates.push('myth_vs_fact_split');
      if (/ne\s+yapmalısın|yapman\s+gereken|asla\s+yapma|yerine|refleks|önlem/iu.test(low)) contextualCandidates.push('decision_fork');
      if (/şebeke|ağ|bağlantı|paravan|aracı|banka|kurum/iu.test(low)) contextualCandidates.push('entity_network_radar');
      if (/katlan|kat\s+kat|artıyor|büyüyor|yıldan|misli|maliyet/iu.test(low)) contextualCandidates.push('risk_multiplier_bars');
      if (/elen|süzül|daral|çoğu|azınlık|oran/iu.test(low)) contextualCandidates.push('funnel_breakdown');
      if (/çünkü|bu\s+yüzden|sonucunda|mekanizma|önce|sonra|ardından/iu.test(low)) contextualCandidates.push('cause_effect_chain');
      if (/katman|cüzdan|usdt|iban|parça/iu.test(low)) contextualCandidates.push('money_layering_web');
      if (/telegram|komisyon|ilan|arbitraj/iu.test(low)) contextualCandidates.push('telegram_job_scam');
      if (/ağır\s+ceza|tck|dosya|hapis|sabıka/iu.test(low)) contextualCandidates.push('case_file_explosion');
      if (/üçgen|yanlışlıkla|iade/iu.test(low)) contextualCandidates.push('triangle_scam_diagram');
      if (/tarayıcı|link|arka\s+plan|sunucu|sistem|akış/iu.test(low) && deriveCloudPipelineStagesFromText(ex, lang)) contextualCandidates.push('cloud_pipeline');

      for (const cid of contextualCandidates) {
        if (canUseSceneIdAt(cid, idx, false)) {
          const built = buildCustomScenePropsForText(cid, ex, { lang });
          const semCheck = validateSceneSemantics(
            { template: 'custom_scene', props: built },
            ex,
            sanitized,
            idx,
            { lang, fullScript }
          );
          if (!semCheck.ok) continue;
          sc.template = 'custom_scene';
          sc.props = built;
          sc.aiReason = isTr ? `V5.0 semantik görsel → ${cid}` : `V5.0 semantic visual → ${cid}`;
          const used = sceneUseIndices.get(cid) || [];
          used.push(idx);
          sceneUseIndices.set(cid, used);
          usedIdsFinal.add(cid);
          lastCustomId = cid;
          return true;
        }
      }

      // 2) Grounded core visual diagram candidate
      const coreVisual = (evalsByIndex[idx]?.candidates || []).find(
        (c) =>
          c.template !== 'broll_placeholder' &&
          c.template !== 'custom_scene' &&
          c.template !== 'browser_card' &&
          c.template !== 'social_toast' &&
          !(c.template === 'document_forensics' && !isDocumentForensicsContext(ex)) &&
          !(c.template === 'evidence_board' && !hasEnoughEvidenceBoardDetail(ex)) &&
          !PLAIN_TEXT_TEMPLATES.has(c.template) &&
          !(c.template === 'layer_peel' && isUnderEightMin && layerPeelCount >= 1) &&
          isCooldownSafe(sanitized, idx, c.template) &&
          isSceneGroundedInContext(c.template, c.props, ex, idx > 0 ? sanitized[idx - 1]?.scriptExcerpt : '').ok
      );
      if (coreVisual) {
        sc.template = coreVisual.template;
        sc.props = { ...coreVisual.props };
        sc.aiReason = isTr ? `V4.5 görsel ritim → ${coreVisual.template}` : `V4.5 visual rhythm → ${coreVisual.template}`;
        return true;
      }

      // 3) Universal Pack E + Pack D pool respecting cooldown=8 & topic locks
      for (let off = 0; off < V44_VISUAL_UPGRADE_POOL.length; off++) {
        const pickId = V44_VISUAL_UPGRADE_POOL[(upgradeCursor + off) % V44_VISUAL_UPGRADE_POOL.length];
        if (pickId === 'evidence_board') {
          if (!hasEnoughEvidenceBoardDetail(ex) || !isCooldownSafe(sanitized, idx, 'evidence_board', 3)) continue;
          const ebProps = buildGroundedEvidenceBoard(ex, lang);
          if (!validateSceneSemantics({ template: 'evidence_board', props: ebProps }, ex, sanitized, idx, { lang, fullScript }).ok) continue;
          sc.template = 'evidence_board';
          sc.props = ebProps;
          sc.aiReason = isTr ? 'V5.0 görsel zenginlik → evidence_board' : 'V5.0 visual richness → evidence_board';
          upgradeCursor = (upgradeCursor + off + 1) % V44_VISUAL_UPGRADE_POOL.length;
          return true;
        }
        if (!canUseSceneIdAt(pickId, idx, false)) continue;
        if (pickId === 'magnifying_glass_scan' && !hasEnoughMagnifierDetail(ex)) continue;
        if (pickId === 'pros_cons_matrix' && !/(?:^|[^\p{L}\p{N}])(?:ama|oysa|fakat|ancak|yerine|karşısında|but|however|whereas|instead)(?=$|[^\p{L}\p{N}])/iu.test(ex)) continue;
        const built = buildCustomScenePropsForText(pickId, ex, { lang });
        const semCheck = validateSceneSemantics(
          { template: 'custom_scene', props: built },
          ex,
          sanitized,
          idx,
          { lang, fullScript }
        );
        if (!semCheck.ok) continue;
        sc.template = 'custom_scene';
        sc.props = built;
        sc.aiReason = isTr ? `V5.0 semantik infografik → ${pickId}` : `V5.0 semantic infographic → ${pickId}`;
        const used = sceneUseIndices.get(pickId) || [];
        used.push(idx);
        sceneUseIndices.set(pickId, used);
        usedIdsFinal.add(pickId);
        lastCustomId = pickId;
        upgradeCursor = (upgradeCursor + off + 1) % V44_VISUAL_UPGRADE_POOL.length;
        return true;
      }
      return false;
    };

    for (let i = 0; i < sanitized.length; i++) {
      const sc = sanitized[i];
      if (!sc || sc.template === 'broll_placeholder') {
        finalPlainRun = 0;
        kineticRun = 0;
        continue;
      }
      if (sc.template === 'kinetic_beat') {
        kineticRun++;
      } else {
        kineticRun = 0;
      }
      if (!PLAIN_TEXT_TEMPLATES.has(sc.template)) {
        finalPlainRun = 0;
        continue;
      }
      finalPlainRun++;
      // V4.5: STRICT max 1 consecutive kinetic_beat (2nd consecutive kinetic_beat upgrades!) & max 2 plain text overall
      if (kineticRun >= 2 || finalPlainRun >= 3) {
        const low = normalizeEditorialText(sc.scriptExcerpt || '').toLocaleLowerCase('tr-TR');
        const isLastTwoOutro =
          i >= sanitized.length - 2 &&
          /(?:görüşmek üzere|bir sonraki|abone|yorumlara|kendine iyi bak|see you|subscribe)/iu.test(low);
        if (isLastTwoOutro && finalPlainRun < 3) {
          continue;
        }
        if (pickV44VisualForScene(i)) {
          finalPlainRun = 0;
          kineticRun = 0;
        }
      }
    }

    // 5E-2) V5.0 Total Plain-Text Cap (ALL plain text cards: kinetic_beat + quote_card + headline_card <= 20%, ZERO word-salad!):
    if (safeDensity === 'full' && isStrictDocTone && sanitized.length >= 6) {
      const maxPlainTotal = Math.max(1, Math.floor(sanitized.length * 0.20));
      const plainIndices = sanitized
        .map((s, idx) => ({ idx, s, wc: String(s.scriptExcerpt || '').split(/\s+/).filter(Boolean).length }))
        .filter(({ idx, s }) => (s.template === 'kinetic_beat' || s.template === 'quote_card' || s.template === 'headline_card') && idx > 0 && idx < sanitized.length - 1);
      let excessP = plainIndices.length - maxPlainTotal;
      if (excessP > 0) {
        plainIndices.sort((a, b) => b.wc - a.wc);
        for (const item of plainIndices) {
          if (excessP <= 0) break;
          if (pickV44VisualForScene(item.idx)) excessP--;
        }
      }
    }

    // 5F) V4.2 Global Double-Currency Sweep on final props ("₺50.000 TL" -> "50.000 TL")
    for (const sc of sanitized) {
      if (!sc?.props || typeof sc.props !== 'object') continue;
      if (/₺/.test(String(sc.props.prefix || '')) && /(?:TL|lira|₺)/iu.test(String(sc.props.suffix || ''))) {
        sc.props.prefix = String(sc.props.prefix).replace(/₺\s*/g, '');
      }
      for (const k of ['title', 'headline', 'text', 'quote', 'caption', 'subtitle', 'sourceAmount', 'offerTitle']) {
        if (typeof sc.props[k] === 'string' && /₺/.test(sc.props[k])) {
          sc.props[k] = normalizeDirectorCurrency(sc.props[k]);
        }
      }
    }

    // 6) Step 5D — V3.7 TR Kicker Diversity Guard (NEVER spam "ÖZET NOT" or repeat same kicker within 3 scenes!)
    if (isTr && safeTone !== 'story') {
      const recentKickers = [];
      for (let i = 0; i < sanitized.length; i++) {
        const sc = sanitized[i];
        if (sc.template === 'broll_placeholder' || !sc.props) continue;
        const field =
          sc.template === 'headline_card'
            ? 'source'
            : sc.template === 'callout_zoom'
              ? 'sourceLabel'
              : sc.template === 'custom_scene'
                ? 'badgeText'
                : 'kicker';
        const curVal = String(sc.props[field] || '').trim();
        if (!curVal) continue;
        const upVal = curVal.toLocaleUpperCase('tr-TR');
        const isBannedSpam = upVal === 'ÖZET NOT' || upVal === 'KEY TAKEAWAY' || upVal === 'EDITORIAL NOTE';
        const isRecentDup = recentKickers.slice(-3).includes(upVal);
        if (isBannedSpam || isRecentDup) {
          if (sc.template === 'custom_scene' && sc.props._lockedStepSequence) {
            // keep ADIM 1/3..3/3 intact
          } else {
            const freshKicker = pickContextualTrKicker(sc.scriptExcerpt, recentKickers.slice(-3), i);
            sc.props[field] = freshKicker;
            recentKickers.push(freshKicker.toLocaleUpperCase('tr-TR'));
            continue;
          }
        }
        recentKickers.push(upVal);
      }
    }
  }

  // Step 6: Split overlong graphics ONLY when density !== 'full'
  const cleaned = sanitized.map(({ _priorityScore, ...rest }) => rest);
  const paced = splitOverlongGraphicScenes(cleaned, 6.0, 5.0, { lang, density: safeDensity });

  // Step 7: Vary cameraMove, stamp lang/tone, enforce Theme Continuity (act_blocks / cohesive_light / cohesive_dark)
  const STORY_FOOTER_CYCLE = ['voice_wave', 'emblem_divider', 'micro_sketch', 'beat_dots'];
  let graphicCounter = 0;
  let storyFooterCounter = 0;
  let lastGfxCam = null;
  for (const sc of paced) {
    if (sc.template === 'broll_placeholder') {
      if (!sc.brollHint) sc.brollHint = generateBrollHint(sc.scriptExcerpt, { lang });
      continue;
    }
    // Re-sanitize any cooldown-replaced fallback props with full tone + locale awareness
    const reSan = sanitizeTemplateProps(sc.template, sc.props, sc.scriptExcerpt, {
      fullScript,
      tone: safeTone,
      lang,
    });
    sc.template = reSan.template;
    sc.props = { ...(reSan.props || {}) };

    const defaultCam = CAMERA_MOVES[graphicCounter % CAMERA_MOVES.length];
    let cam = sc.props?.cameraMove && ALLOWED_CAMERA_MOVES.has(sc.props.cameraMove) ? sc.props.cameraMove : defaultCam;
    if (cam === lastGfxCam) {
      cam = CAMERA_MOVES[(CAMERA_MOVES.indexOf(cam) + 1) % CAMERA_MOVES.length];
    }

    if (['kinetic_beat', 'quote_card', 'headline_card', 'callout_zoom'].includes(sc.template)) {
      if (safeTone === 'story' && (!sc.props.footerVisual || sc.props.footerVisual === 'auto')) {
        const fv = STORY_FOOTER_CYCLE[storyFooterCounter % STORY_FOOTER_CYCLE.length];
        sc.props.footerVisual = fv;
        if (fv === 'micro_sketch' && !sc.props.sketchKind) {
          sc.props.sketchKind = pickMicroSketchForSentence(sc.scriptExcerpt, {
            tone: safeTone,
            fallbackIndex: storyFooterCounter,
          });
        }
        storyFooterCounter++;
      } else if (!sc.props.footerVisual) {
        sc.props.footerVisual = 'auto';
      }
      if (sc.props.footerVisual === 'micro_sketch' && !sc.props.sketchKind) {
        sc.props.sketchKind = pickMicroSketchForSentence(sc.scriptExcerpt, {
          tone: safeTone,
          fallbackIndex: graphicCounter,
        });
      }
    }

    sc.props = { ...(sc.props || {}), cameraMove: cam, lang, tone: safeTone };
    lastGfxCam = cam;
    graphicCounter++;
  }

  // Enforce cohesive or act-block theme continuity (eliminates per-scene dark/light ping-pong strobe!)
  enforceThemeContinuity(paced, { themePolicy: safeThemePolicy, tone: safeTone });

  // Step 8: Mascot Default = "none" unless autoMascot === true
  if (autoMascot !== true) {
    for (const sc of paced) {
      if (sc.props && sc.props.mascot) delete sc.props.mascot;
    }
  } else {
    const gfxList = paced.filter((s) => s.template !== 'broll_placeholder');
    if (gfxList.length > 0) {
      const targetCount = Math.min(gfxList.length, Math.max(1, Math.round(paced.length * 0.4)));
      let withMascot = gfxList.filter((s) => s.props?.mascot?.pose && s.props.mascot.pose !== 'none');
      if (withMascot.length > targetCount) {
        const keep = new Set(withMascot.slice(0, targetCount));
        for (const s of withMascot) if (!keep.has(s)) delete s.props.mascot;
        withMascot = gfxList.filter((s) => s.props?.mascot?.pose && s.props.mascot.pose !== 'none');
      }
      for (const sc of gfxList) {
        if (withMascot.length >= targetCount) break;
        if (!sc.props?.mascot?.pose) {
          sc.props.mascot = inferMascotReaction(sc, lang);
          withMascot.push(sc);
        }
      }
    }
  }

  return paced;
}

function runLocalAutoDirector(
  scenes,
  availableLogos = [],
  { lang = 'en', density = 'full', tone = 'documentary', illustrativeMix = 'balanced', themePolicy = 'act_blocks', autoMascot = false } = {}
) {
  const safeDensity = normalizeDensity(density);
  const safeMix = normalizeIllustrativeMix(illustrativeMix, tone);
  const safeThemePolicy = normalizeThemePolicy(themePolicy);
  const fullScript = scenes.map((s) => s.scriptExcerpt || '').join(' ');
  const evals = scenes.map((sc, idx) =>
    evaluateSceneLocally(sc, availableLogos, {
      prevExcerpt: idx > 0 ? scenes[idx - 1]?.scriptExcerpt || '' : '',
      lang,
      tone,
      illustrativeMix: safeMix,
    })
  );

  const total = scenes.length;
  const bounds = getDensityBounds(total, safeDensity);
  const maxHeadlines = safeDensity === 'full' ? Math.max(3, Math.ceil(total * 0.28)) : 2;

  const ranked = evals
    .map((ev, idx) => ({ idx, ev, best: ev.best, score: ev.best ? ev.best.score : -1 }))
    .filter((r) => r.best && (safeDensity === 'full' || r.score >= 58))
    .sort((a, b) => b.score - a.score);

  const chosenMap = new Map();
  const usedCounts = new Map();

  for (const r of ranked) {
    if (chosenMap.size >= bounds.target) break;
    const isCooldownOk = (tpl) => {
      for (let d = 1; d <= TEMPLATE_COOLDOWN; d++) {
        if (chosenMap.get(r.idx - d)?.template === tpl) return false;
        if (chosenMap.get(r.idx + d)?.template === tpl) return false;
      }
      return true;
    };
    const sortedCands = [...(r.ev.candidates || [])].sort(
      (a, b) => (b.score - (usedCounts.get(b.template) || 0) * 10) - (a.score - (usedCounts.get(a.template) || 0) * 10)
    );
    const validPick = sortedCands.find(
      (c) =>
        isCooldownOk(c.template) &&
        (c.template !== 'headline_card' || (usedCounts.get('headline_card') || 0) < maxHeadlines)
    );
    if (validPick) {
      chosenMap.set(r.idx, validPick);
      usedCounts.set(validPick.template, (usedCounts.get(validPick.template) || 0) + 1);
    }
  }

  const rawPlanned = scenes.map((sc, idx) => {
    const pick = chosenMap.get(idx);
    if (pick) {
      return {
        ...sc,
        sceneIndex: idx,
        template: pick.template,
        props: pick.props,
        aiReason: pick.aiReason,
        brollHint: '',
        _priorityScore: pick.score,
      };
    }
    const ev = evals[idx];
    return {
      ...sc,
      sceneIndex: idx,
      template: 'broll_placeholder',
      props: {},
      aiReason: ev.placeholderReason,
      brollHint: ev.brollHint,
      _priorityScore: 0,
    };
  });

  return enforceDirectorGuardrails(rawPlanned, evals, {
    fullScript,
    lang,
    density: safeDensity,
    tone,
    illustrativeMix: safeMix,
    themePolicy: safeThemePolicy,
    autoMascot,
  });
}

// ============================================================================
// CHUNKED GEMINI FLASH DIRECTOR (12-15 Scenes/Chunk + Strict sceneIndex Lock + Targeted Retry)
// ============================================================================

function buildVideoSummary(scenes) {
  const cleanTexts = scenes.map((s) => normalizeEditorialText(s.scriptExcerpt || '')).filter(Boolean);
  if (cleanTexts.length === 0) return 'Editorial documentary video.';
  if (cleanTexts.length <= 2) return cleanTexts.join(' ');
  const first = truncateAtWordBoundary(cleanTexts[0], 140);
  const mid = truncateAtWordBoundary(cleanTexts[Math.floor(cleanTexts.length / 2)], 120);
  const last = truncateAtWordBoundary(cleanTexts[cleanTexts.length - 1], 120);
  return `${first} ... ${mid} ... ${last}`;
}

function safeParseGeminiJson(rawText) {
  const stripped = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch {
    // Attempt mild repair (trailing commas before } or ])
    const repaired = stripped.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(repaired);
    } catch {
      const start = repaired.indexOf('{');
      const end = repaired.lastIndexOf('}');
      if (start >= 0 && end > start) {
        return JSON.parse(repaired.slice(start, end + 1));
      }
      throw new Error('Malformed JSON returned by Gemini');
    }
  }
}

export function buildGeminiChunkPrompt({
  chunkScenes,
  allScenes = [],
  familyAssignments = [],
  videoSummary,
  previousLast3Templates,
  availableLogos,
  lang,
  density,
  tone = 'documentary',
  illustrativeMix = 'balanced',
  autoMascot,
  chunkNumber,
  totalChunks,
  memoryBlock = null,
  memoryPath = null,
}) {
  const isTr = lang === 'tr';
  const safeDensity = normalizeDensity(density);
  const safeTone = tone === 'story' || tone === 'investigative' ? tone : 'documentary';
  const safeMix = normalizeIllustrativeMix(illustrativeMix, safeTone);
  const curYear = getCurrentYearStr();

  const toneInstruction =
    safeTone === 'story'
      ? 'PERSONAL & STORY TONE (STRICT): Warm, human, poetic narrative. NEVER emit corporate/analytical kickers or badges ("ÖZET NOT", "KEY TAKEAWAY", "ANALİZ", "ANALYSIS", "YANLIŞ VARSAYIM", "ZAMAN FARKI", "DERİN GERÇEK", "BAKIŞ AÇISI", "RİSKLİ", "DECISION POINT") — leave kicker/sourceLabel/calloutNote empty ("") or warm & minimal. Favor custom_scene (7 cutout story scenes), kinetic_beat, quote_card, headline_card, timeline_strip, rolling_counter, before_after_wipe, fork_path (with gentle labels). Do NOT pick code_window, system_map, document_forensics, or spectrum_gauge unless genuine tech/system context exists.'
      : safeTone === 'investigative'
        ? 'INVESTIGATION & DEBUNK TONE: Forensic documentary pacing. Actively prioritize Pack E high-impact visuals + Pack D universal infographics + Pack A/B/C/Core diagrams so 80-85% of scenes are rich visuals and ONLY 15-20% are kinetic_beat (NEVER 2 kinetic_beat in a row).'
        : 'TECH & DOCUMENTARY TONE: Crisp Vox / Johnny Harris analytical editorial pacing. Actively prioritize Pack E high-impact visuals + Pack D universal infographics + Core data/system diagrams so 80-85% of scenes are rich visuals and ONLY 15-20% are kinetic_beat (NEVER 2 kinetic_beat in a row).';

  const illustrativeInstruction =
    safeMix === 'story_heavy'
      ? 'ILLUSTRATIVE MIX = STORY HEAVY (55-70% custom_scene): Use hand-drawn "custom_scene" on ~55-70% of scenes (especially the 7 cutout_* scenes for stories), alternating with breathing quote_card / kinetic_beat / rolling_counter cards. NEVER repeat the same sceneId back-to-back, and use each sceneId at most once on short videos (<90s). Add rhythmic "hatchWipe": "in" | "out" | "both" on key transitions.'
      : safeMix === 'balanced'
        ? 'ILLUSTRATIVE MIX = V4.5 HIGH-IMPACT VISUAL TARGET (80-85% rich infographics/UI/diagrams, ONLY 15-20% kinetic_beat, MAX 1 consecutive kinetic_beat): Actively choose from the full live Pack E + Pack D + Pack C + Pack B + Pack A + Core catalog below. Respect cooldown >= 8 scenes and max 2 uses per sceneId (triangle_scam_diagram & iceberg_hidden_layers max 1).'
        : 'ILLUSTRATIVE MIX = INFOGRAPHIC-FIRST (80-85% rich infographics, <=20% kinetic_beat): Use Pack E + Pack D + standard data/editorial templates primarily; NEVER place two kinetic_beat cards back-to-back.';

  const trHighlightInstruction = isTr
    ? 'TURKISH HIGHLIGHT & LANGUAGE RULE (STRICT): In highlightWord/highlightText, NEVER highlight a single bare sentence-final conjugated verb/copula (e.g. "bitiyor", "seçmekmiş", "aitmiş", "kaldı", "oldu", "geçti"). Highlight the meaningful 2-3 word noun/adverbial phrase immediately before the verb or leave empty "". Format 4+ digit non-year numbers with dots (e.g. "5.500 GÜN"). NEVER output English labels ("KEY TAKEAWAY", "PRIMARY CLUE", "VERIFIED RECORD", "LINKED SIGNAL") in Turkish scenes!'
    : 'Highlight a meaningful 1-3 word noun/key phrase (not a bare filler verb).';

  const densityInstruction =
    safeDensity === 'full'
      ? 'FULL VISUAL (100%): DO NOT use "broll_placeholder" on ANY scene! Every scene MUST get a grounded editorial graphic: target 80-85% rich infographics/UI/diagrams and ONLY 15-20% kinetic_beat (MAX 1 consecutive kinetic_beat — NEVER 2 in a row!).'
      : safeDensity === 'high'
        ? 'HIGH DENSITY (~75%): Assign graphics to ~75% of scenes; use "broll_placeholder" sparingly.'
        : 'BALANCED (~45%): Assign graphics to ~45% of scenes and leave storytelling beats as "broll_placeholder".';

  const mascotInstruction = autoMascot
    ? `2D SHEEP MASCOT (ENABLED ~40%): Optional "mascot" inside "props" on punchy moments only: { "pose": "skeptical"|"working"|"curious"|"panic"|"fleeced", "anchor": "bottom-right"|"bottom-left", "scale": 0.32, "note": "<2-4 words>" }`
    : '2D SHEEP MASCOT (DISABLED): DO NOT include "mascot" in any scene props.';

  const reasonLangInstruction = isTr
    ? 'Her sahne için 1 kısa satırlık Türkçe "aiReason" yaz.'
    : 'Write a concise 1-line English "aiReason" for every scene.';

  const famByIndex = new Map(familyAssignments.map((a) => [a.sceneIndex, a]));
  const candidatePool = new Set(['kinetic_beat', 'quote_card', 'custom_scene']);

  const payloadScenes = chunkScenes.map((s) => {
    const fam = famByIndex.get(s.sceneIndex);
    const allowedForScene = fam?.candidates?.length ? fam.candidates : TEMPLATE_FAMILIES.editorial;
    allowedForScene.forEach((t) => candidatePool.add(t));
    if (safeDensity !== 'full') candidatePool.add('broll_placeholder');
    const prevTxt = s.sceneIndex > 0 && allScenes[s.sceneIndex - 1] ? normalizeEditorialText(allScenes[s.sceneIndex - 1].scriptExcerpt || '') : '';
    return {
      sceneIndex: s.sceneIndex,
      id: s.id,
      startSec: s.startSec,
      endSec: s.endSec,
      assignedFamily: fam?.family || 'editorial',
      allowedTemplates: allowedForScene.includes('custom_scene') ? allowedForScene : [...allowedForScene, 'custom_scene'],
      prevHintOnly: prevTxt.slice(0, 90),
      text: normalizeEditorialText(s.scriptExcerpt || ''),
    };
  });

  // Stage-2 focused core template catalog
  const catalogLines = Array.from(candidatePool)
    .filter((tpl) => TEMPLATE_CATALOG[tpl])
    .map((tpl, i) => {
      const meta = TEMPLATE_CATALOG[tpl];
      return `${i + 1}. "${tpl}" [${meta.family}]: USE WHEN: ${meta.use_when} NOT WHEN: ${meta.not_when} PROPS: ${meta.schema}`;
    })
    .join('\n');

  // V4.5 LIVE DYNAMIC CATALOG SYNC: pull EVERY active custom_scene & core template straight from registry.js!
  const liveCatalog = getDirectorTemplateCatalog({ tone: safeTone });
  const customCatalogEntries = liveCatalog.filter((entry) => entry.template === 'custom_scene');
  const formatCatalogLine = (entry) => {
    const req = Array.isArray(entry.requiredProps) && entry.requiredProps.length
      ? entry.requiredProps.join(', ')
      : 'caption';
    const limits = `max=${entry.maxPerVideo}, gap>=${entry.minGapScenes}`;
    return `- "${entry.id}" [${entry.pack}/${entry.category}] (${limits}) — ${entry.useWhen} | requiredProps: { sceneId: "${entry.id}", ${req} }`;
  };
  const packEEntries = customCatalogEntries.filter((e) => e.pack === 'pack_e');
  const packDEntries = customCatalogEntries.filter((e) => e.pack === 'pack_d');
  const otherCustomEntries = customCatalogEntries.filter((e) => e.pack !== 'pack_e' && e.pack !== 'pack_d');

  const packEBlock = packEEntries.map(formatCatalogLine).join('\n');
  const packDBlock = packDEntries.map(formatCatalogLine).join('\n');
  const otherCustomBlock = otherCustomEntries
    .map((e) => `${e.id}(${e.requiredProps.join('/')}${e.maxPerVideo === 1 ? ',max=1' : ''})`)
    .join(' | ');

  const safeLogos = normalizeAvailableLogos(availableLogos);
  const resolvedMemoryBlock =
    typeof memoryBlock === 'string'
      ? memoryBlock.trim()
      : buildMemoryPromptBlock({
          sceneTexts: chunkScenes.map((s) => s.scriptExcerpt || ''),
          lang: isTr ? 'tr' : 'en',
          memoryPath,
        });
  const memorySection = resolvedMemoryBlock ? `\n${resolvedMemoryBlock}\n` : '';

  return `You are a broadcast-grade YouTube documentary art director (Vox / Johnny Harris / Forensic Documentary Pro V5.1).
Chunk ${chunkNumber}/${totalChunks}. Overall video topic summary: "${videoSummary}"
Live catalog synced: ${liveCatalog.length} active templates (${customCatalogEntries.length} custom_scene + core).
Previous chunk's last 3 templates (DO NOT repeat these at the start of this chunk): ${JSON.stringify(previousLast3Templates)}

STAGE-2 CORE TEMPLATE CATALOG (follow each scene's assignedFamily & allowedTemplates strictly; respect NOT WHEN):
${catalogLines}

LIVE PACK E HIGH-IMPACT UNIVERSAL VISUALS (use via template: "custom_scene" — ALL ${packEEntries.length} synced from registry):
${packEBlock}

LIVE PACK D UNIVERSAL INFOGRAPHICS (use via template: "custom_scene" — ALL ${packDEntries.length} synced from registry):
${packDBlock}

OTHER LIVE CUSTOM SCENES (${otherCustomEntries.length} Pack A/B/C/Core scenes via template: "custom_scene"):
${otherCustomBlock}

ALLOWED 61 LUCIDE ICON KEYS (NEVER use "car" or "car_alert"):
${JSON.stringify(ICON_NAMES)}
AVAILABLE LOGOS: ${JSON.stringify(safeLogos)}

V5.0 CONCEPTUAL QUALITY — BAD vs. GOOD EXAMPLES (STRICTLY ENFORCED BY validateSceneSemantics):
- BAD (REJECTED NO_WORD_SALAD): chopping a sentence word-by-word into slots -> ["Senin", "Hesaptan", "Para"] or ["Türk", "Ceza", "Kanunu"] or ["Usdt", "Ye", "Çevriliyor"] or ["Hesaplarına", "Anında", "Bloke"].
- GOOD: distilling real conceptual labels from the full idea block -> ["Ara Hesaplar", "P2P Kripto", "USDT Sabit Coin", "Soğuk Cüzdan"] or ["İlan Tuzağı", "Kiralık IBAN", "Kripto Çıkışı", "Savcılık Dosyası"].
- BAD (REJECTED NO_FABRICATED_METRICS): inventing "%80" on percentage_donut_gauge without a spoken percentage, OR putting random sentence words into psych_trigger_meter ("Videoyu %62 / Özellikle %78 / Kolay %94").
- GOOD: use percentage_donut_gauge ONLY when the scene states a real percentage/ratio; use psych_trigger_meter ONLY for genuine psychological manipulation with real conceptual triggers ("Kolay Kazanç Vaadi", "Mantık Filtresi Kapanması", "Aciliyet Baskısı").
- BAD (REJECTED NO_DUPLICATE_SIDES): before === after ("ÖNCE: İşin en tehlikeli kısmı -> SONRA: İşin en tehlikeli kısmı").
- GOOD: two genuinely contrasting states ("ÖNCE: Temiz adli sicil ve aktif hesap -> SONRA: Bloke hesaplar ve ağır ceza dosyası").
- BAD (REJECTED NO_EMPTY_SLOTS): leaving empty or number-only cards ("02", "03", "04"). Every slot MUST carry a concise conceptual phrase.
- BAD (REJECTED NO_TRUNCATED_CLAUSE): clipping half-clauses into boxes -> "Birinci bölümde 15 TL'lik", "Modern siber suçların", "Kendi hesabını kullanırsa polis", "Kendi adını", "Kendi geleceğini birkaç bin liraya", "Çalınan parayı yakalanmadan nakde".
- GOOD (2-5 WORD COMPLETE CONCEPTUAL HEADLINES): synthesize punchy self-contained titles -> "En Zayıf Halka: Nakde Çevirmek", "Kendi Hesabı → 5 Dk'da Tespit", "15 TL Sembolik Yem", "Kiralık IBAN Tuzağı", "Temiz Sicil → Ağır Ceza".

STRICT V5.1 PRECISION RULES:
1. EXACT sceneIndex LOCK & STRICT SCENE ISOLATION (ZERO FORWARD SPOILERS!): Return ONE object for EVERY sceneIndex in SCENES below. Copy "sceneIndex" and "id" EXACTLY. Write every title, node, quote, bullet, and number EXCLUSIVELY from THAT scene's own "text" field! NEVER borrow, preview, or spoil quotes, punchlines, verdicts, or farewells ("görüşmek üzere", "bir sonraki otopsi", "abone") from later scenes!
2. 80-85% RICH INFOGRAPHIC DENSITY (V5.0): In documentary/investigative full mode, target 80-85% rich conceptual infographics (Pack E + Pack D + Pack A/B/C + Core charts/diagrams) and keep ALL plain-text cards combined (kinetic_beat + quote_card + headline_card) <= 20% of scenes! NEVER place two plain-text cards back-to-back (max 1 consecutive)!
3. ZERO PLACEHOLDERS & ZERO LEAKS: NEVER emit generic placeholders ("Bölüm 1", "Bölüm 2", "Aşama 01", "Toplam Akış", "Son Çıkış", "ornek-sayfa.example", "app.local", "Görünen İlk Kalem", "Ek Katman 01", "Bağlantılı İz", "Çapraz eşleşme", "Kritik Kaynak", "Destekleyici iz") or English labels ("KEY TAKEAWAY", "PRIMARY CLUE", "VERIFIED RECORD", "DATA BREAKDOWN", "BEFORE", "AFTER") in Turkish scenes, or unrelated EP01 cargo strings ("KARGO BİLGİ", "15 TL işlem ücretini", "15 TL · KÜÇÜK YEM", "kargo-takip-odeme.xyz", "KARGO BİLDİRİMİ") unless literally spoken in THIS video!
4. STRICT TOPIC LOCKS:
   - "browser_address_bar" / "trust_badge_illusion" ONLY when text explicitly mentions a website/URL/domain/link.
   - "sms_thread_spoof" / "sms_phishing_hook" / "social_toast" (MESAJLAR) ONLY when text explicitly mentions SMS, message, notification, WhatsApp, Telegram, DM, or alert — and ALWAYS populate senderName/spoofMsg from THIS scene's topic (NEVER cargo defaults!).
   - "iceberg_hidden_layers" MAX 1 per episode AND ONLY when text explicitly contrasts surface/iceberg/tip vs hidden mass underneath!
   - "document_forensics" ONLY on >=5-word scenes explicitly discussing a document, law, contract, dossier, or log (NEVER on short fragments like "5 Kollu").
   - "evidence_board" ONLY when text genuinely names 2+ distinct entities/clues/sources (NEVER echo single words from the title or fill with generic labels).
   - "verdict_stamp_card" ONLY when debunking/confirming a claim (NEVER on closings/bridges).
   - NEVER put "leaking_pipe_money" on sceneIndex 0 or non-salary/budget scenes.
5. FUZZY QUANTIFIER RULE: NEVER turn fuzzy Turkish quantifiers ("birkaç bin", "yüz binlerce", "on binlerce", "binlerce", "milyonlarca", "onlarca", "yüzlerce") into exact rolling_counter numbers (like 1000, 100, 99, 10)! Every rolling_counter MUST include a clear subtitle/label.
6. COOLDOWN: Keep custom_scene sceneIds >= 8 scenes apart (max 2 per episode; triangle_scam_diagram & iceberg_hidden_layers max 1; timeline_chapter_stamp unlimited on chapter markers).
7. DISTINCT METADATA: Never repeat the same string across source / badge / date / kicker. Never invent "2024" or unspoken dates (current year is ${curYear}).
8. VIDEO TONE PROFILE: ${toneInstruction}
9. ILLUSTRATIVE MIX: ${illustrativeInstruction}
10. HIGHLIGHT & NUMBER HYGIENE: ${trHighlightInstruction}
11. VISUAL DENSITY: ${densityInstruction}
12. ${mascotInstruction}
13. ${reasonLangInstruction}
${memorySection}
SCENES:
${JSON.stringify(payloadScenes, null, 2)}

Reply strictly in valid JSON:
{ "scenes": [{ "sceneIndex": 0, "id": "scene_01", "template": "...", "props": {}, "aiReason": "...", "brollHint": "" }] }`;
}

async function callGeminiForChunk(prompt, apiKey, models = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-flash-latest']) {
  let lastErr = null;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.28,
            maxOutputTokens: 16384,
          },
        }),
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastErr = new Error(`Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 180)}`);
        continue;
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = safeParseGeminiJson(rawText);
      const list = Array.isArray(parsed?.scenes) ? parsed.scenes : null;
      if (!list || list.length === 0) {
        lastErr = new Error(`Gemini ${model} returned empty scenes array.`);
        continue;
      }
      return { scenes: list, model };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }
  throw lastErr || new Error('Gemini API unreachable.');
}

/**
 * Secondary LLM Fallback: Groq Chat Completions (uses existing .env GROQ_API_KEY only when Gemini fails).
 */
async function callGroqForChunk(prompt, groqApiKey, models = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']) {
  let lastErr = null;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          temperature: 0.25,
          max_tokens: 8192,
          messages: [
            { role: 'system', content: 'You are a broadcast documentary art director. Reply strictly in valid JSON matching the user schema.' },
            { role: 'user', content: prompt },
          ],
        }),
      });
      clearTimeout(timer);
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastErr = new Error(`Groq ${model} HTTP ${res.status}: ${errBody.slice(0, 180)}`);
        continue;
      }
      const data = await res.json();
      const rawText = data?.choices?.[0]?.message?.content || '';
      const parsed = safeParseGeminiJson(rawText);
      const list = Array.isArray(parsed?.scenes) ? parsed.scenes : null;
      if (!list || list.length === 0) {
        lastErr = new Error(`Groq ${model} returned empty scenes array.`);
        continue;
      }
      return { scenes: list, model: `groq/${model}` };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }
  throw lastErr || new Error('Groq API unreachable.');
}

/**
 * Shared JSON LLM client reusing the exact configured Gemini (primary) + Groq (fallback) chain.
 */
export async function callLlmJsonWithFallback(
  prompt,
  {
    geminiApiKey = String(process.env.GEMINI_API_KEY || '').trim(),
    groqApiKey = String(process.env.GROQ_API_KEY || '').trim(),
    systemPrompt = 'You are a broadcast documentary art director. Reply strictly in valid JSON matching the requested schema.',
    temperature = 0.35,
    maxTokens = 8192,
  } = {}
) {
  let lastErr = null;
  if (geminiApiKey) {
    const geminiModels = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
    for (const model of geminiModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature,
              maxOutputTokens: Math.max(4096, maxTokens),
            },
          }),
        });
        clearTimeout(timer);
        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          lastErr = new Error(`Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 180)}`);
          continue;
        }
        const data = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = safeParseGeminiJson(rawText);
        if (parsed && typeof parsed === 'object') {
          return { data: parsed, provider: 'gemini', model };
        }
        lastErr = new Error(`Gemini ${model} returned non-object JSON.`);
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }
  }
  if (groqApiKey) {
    const groqModels = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
    for (const model of groqModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqApiKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            response_format: { type: 'json_object' },
            temperature,
            max_tokens: maxTokens,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: prompt },
            ],
          }),
        });
        clearTimeout(timer);
        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          lastErr = new Error(`Groq ${model} HTTP ${res.status}: ${errBody.slice(0, 180)}`);
          continue;
        }
        const data = await res.json();
        const rawText = data?.choices?.[0]?.message?.content || '';
        const parsed = safeParseGeminiJson(rawText);
        if (parsed && typeof parsed === 'object') {
          return { data: parsed, provider: 'groq', model: `groq/${model}` };
        }
        lastErr = new Error(`Groq ${model} returned non-object JSON.`);
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }
  }
  throw lastErr || new Error('No LLM API key available.');
}

async function callLlmWithFallback(prompt, { geminiApiKey = '', groqApiKey = '' } = {}) {
  let geminiErr = null;
  if (geminiApiKey) {
    try {
      return await callGeminiForChunk(prompt, geminiApiKey);
    } catch (err) {
      geminiErr = err;
    }
  }
  if (groqApiKey) {
    return await callGroqForChunk(prompt, groqApiKey);
  }
  throw geminiErr || new Error('No LLM API key available.');
}

// ============================================================================
// V4.5 STAGE-2 QUALITY AUDITOR, FORWARD SPOILER GUARD & SELF-REPAIR PASS
// ============================================================================

const SPOILER_STOP_WORDS = new Set([
  've', 'veya', 'ama', 'fakat', 'lakin', 'ancak', 'ile', 'için', 'gibi', 'kadar', 'daha', 'çok',
  'bir', 'iki', 'bu', 'şu', 'o', 'de', 'da', 'ki', 'mi', 'mı', 'mu', 'mü', 'ne', 'nasıl', 'neden',
  'olarak', 'olan', 'olur', 'oldu', 'değil', 'ise', 'her', 'tüm', 'bütün', 'kendi', 'sadece', 'artık',
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'into', 'are', 'was', 'were', 'not',
  'but', 'you', 'they', 'their', 'have', 'has', 'had', 'will', 'would', 'about', 'just', 'only',
]);

function extractPropsTextStrings(value, out = []) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length >= 2) out.push(trimmed);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) extractPropsTextStrings(item, out);
    return out;
  }
  if (value && typeof value === 'object') {
    const skipKeys = new Set(['sceneId', 'theme', 'lang', 'tone', 'icon', 'cameraMove', 'hatchWipe', 'color', 'accent', 'role', 'id', 'from', 'to', 'at']);
    for (const [k, v] of Object.entries(value)) {
      if (skipKeys.has(k) || k.startsWith('_')) continue;
      extractPropsTextStrings(v, out);
    }
  }
  return out;
}

function tokenizeContentWords(text) {
  return String(text || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zçğıöşü0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !SPOILER_STOP_WORDS.has(w));
}

/**
 * V4.5 Forward-Spoiler Guard:
 * Detects when a scene's visual props prematurely steal a quote, punchline, or closing farewell
 * belonging to a future scene (j >= sceneIdx + 2) instead of matching its own scriptExcerpt.
 */
export function detectForwardSpoilerLeak(sceneIdx, props = {}, allScenes = []) {
  if (!Array.isArray(allScenes) || sceneIdx < 0 || sceneIdx >= allScenes.length) return null;
  const ownText = normalizeEditorialText(allScenes[sceneIdx]?.scriptExcerpt || '');
  const ownLow = ownText.toLocaleLowerCase('tr-TR');
  const propStrings = extractPropsTextStrings(props);
  if (propStrings.length === 0) return null;
  const joinedProps = propStrings.join(' ');
  const propsLow = joinedProps.toLocaleLowerCase('tr-TR');

  // 1) Closing / farewell phrase leaked into any non-final scene (unless literally spoken here)
  const farewellRx = /\b(?:görüşmek\s+üzere|bir\s+sonraki\s+(?:otopsi|bölüm|video)|abone\s+ol|yorumlara\s+yaz|kendine\s+iyi\s+bak|see\s+you\s+in\s+the\s+next|subscribe\s+for)\b/iu;
  if (sceneIdx < allScenes.length - 2 && farewellRx.test(propsLow) && !farewellRx.test(ownLow)) {
    return `Forward spoiler: closing farewell leaked into scene ${sceneIdx + 1}`;
  }

  // 2) Content-word theft from a future scene j >= sceneIdx + 2 while poorly matching own scene
  const propTokens = Array.from(new Set(tokenizeContentWords(joinedProps)));
  if (propTokens.length < 3) return null;
  const ownTokenSet = new Set(tokenizeContentWords(ownText));
  const ownOverlapHits = propTokens.filter((t) => ownTokenSet.has(t)).length;
  const ownOverlapRatio = ownOverlapHits / propTokens.length;
  if (ownOverlapRatio >= 0.35) return null;

  for (let j = sceneIdx + 2; j < allScenes.length; j++) {
    const futureText = normalizeEditorialText(allScenes[j]?.scriptExcerpt || '');
    const futureTokens = new Set(tokenizeContentWords(futureText));
    if (futureTokens.size < 3) continue;
    const futureHits = propTokens.filter((t) => futureTokens.has(t) && !ownTokenSet.has(t)).length;
    const futureRatio = futureHits / propTokens.length;
    if (futureHits >= 3 && futureRatio >= 0.45) {
      return `Forward spoiler: scene ${sceneIdx + 1} props stole content from future scene ${j + 1} (${futureHits}/${propTokens.length} tokens)`;
    }
  }
  return null;
}

function hasForbiddenPlaceholderInProps(props = {}, fullScript = '', lang = 'tr') {
  const serialized = JSON.stringify(props || {});
  for (const rx of V44_FORBIDDEN_PLACEHOLDER_PATTERNS) {
    if (rx.test(serialized)) return `Forbidden placeholder matched: ${rx.source}`;
  }
  if (lang === 'tr') {
    for (const rx of TR_FORBIDDEN_EN_LABEL_PATTERNS) {
      if (rx.test(serialized)) return `Forbidden English label in Turkish scene: ${rx.source}`;
    }
  }
  const scriptLow = String(fullScript || '').toLocaleLowerCase('tr-TR');
  if (scriptLow && !/\bkargo\b/iu.test(scriptLow) && /(?:\bkargo\b|\bKARGO\s+BİLGİ\b|işlem\s+ücretini\s+ödeyin)/iu.test(serialized)) {
    return 'Cross-topic EP01 cargo leak in non-cargo script';
  }
  if (scriptLow && !/\b15\s*tl\b/iu.test(scriptLow) && /\b15\s*tl\b/iu.test(serialized)) {
    return 'Cross-topic EP01 15 TL leak in unrelated script';
  }
  return null;
}

function isCustomScenePropsComplete(sceneId, props = {}) {
  const p = props && typeof props === 'object' ? props : {};
  const hasStr = (v) => typeof v === 'string' && v.trim().length > 0;
  const hasArr = (v, min = 1) => Array.isArray(v) && v.length >= min;
  if (sceneId === 'redacted_dossier') return hasArr(p.lines, 2);
  if (sceneId === 'pros_cons_matrix') return hasArr(p.leftItems, 1) && hasArr(p.rightItems, 1);
  if (sceneId === 'contract_clause_zoom') return hasStr(p.focusLine) || hasStr(p.caption);
  if (sceneId === 'telegram_job_scam') return hasStr(p.offerTitle) || hasArr(p.offerLines, 1);
  if (sceneId === 'money_layering_web') return (hasStr(p.sourceLabel) || hasStr(p.sourceAmount)) && hasArr(p.midNodes, 2);
  if (sceneId === 'case_file_explosion') return hasStr(p.originTitle) || hasStr(p.lawCode) || Number(p.fileCount) >= 2;
  if (sceneId === 'triangle_scam_diagram') return hasStr(p.topLabel) || hasStr(p.leftLabel) || hasStr(p.rightLabel);
  if (sceneId === 'hidden_cost_stack') return hasArr(p.layers, 2);
  if (sceneId === 'cloud_pipeline') return hasArr(p.stages, 3);
  if (sceneId === 'trust_badge_illusion') return hasArr(p.signals, 2) || hasStr(p.url);
  if (sceneId === 'browser_address_bar') return hasStr(p.fakeUrl) || hasStr(p.realUrl);
  if (sceneId === 'threshold_scale') return hasStr(p.smallValue) || hasStr(p.largeValue);
  if (sceneId === 'iceberg_hidden_layers') return hasStr(p.surfaceLabel) && hasArr(p.hiddenLayers, 2);
  if (sceneId === 'cause_effect_chain') return hasArr(p.steps, 2) || (Boolean(p.step1) && Boolean(p.step2));
  if (sceneId === 'myth_vs_fact_split') return hasStr(p.mythTitle) || hasStr(p.factTitle) || hasArr(p.mythPoints, 1) || hasArr(p.factPoints, 1);
  if (sceneId === 'consequence_cascade') return Boolean(p.trigger || p.triggerTitle) && hasArr(p.effects, 2);
  if (sceneId === 'spotlight_dossier_profile') return (hasStr(p.centerTitle) || hasStr(p.title)) && hasArr(p.signals, 2);
  if (sceneId === 'funnel_breakdown') return hasArr(p.stages, 2);
  if (sceneId === 'risk_multiplier_bars') return hasArr(p.bars, 2);
  if (sceneId === 'decision_fork') return hasStr(p.situation) || (hasStr(p.wrongTitle) && hasStr(p.rightTitle));
  if (sceneId === 'entity_network_radar') return Boolean(p.hub || p.hubTitle) && hasArr(p.nodes, 2);
  // V4.5 Pack E completeness checks (1:1 aligned with v45-pack-e-high-impact-visuals.js & graphics-engine.js)
  if (sceneId === 'timeline_horizontal_steps') return hasArr(p.steps, 2);
  if (sceneId === 'checklist_shield_rules') return hasArr(p.rules, 1);
  if (sceneId === 'versus_balance_scale') return hasStr(p.lightLabel || p.lightValue) && hasStr(p.heavyLabel || p.heavyValue);
  if (sceneId === 'percentage_donut_gauge') return Number(String(p.percent ?? '').replace(/[^\d.]/g, '')) > 0 || hasStr(p.centerLabel);
  if (sceneId === 'bank_ledger_freeze') return hasArr(p.rows, 2);
  if (sceneId === 'legal_article_card') return hasStr(p.code) || hasStr(p.penalty) || hasStr(p.summary);
  if (sceneId === 'psych_trigger_meter') return hasArr(p.triggers, 2);
  if (sceneId === 'before_after_state') return hasStr(p.beforeTitle) || hasStr(p.afterTitle);
  if (sceneId === 'alert_radar_pulse') return hasStr(p.exposedTarget);
  if (sceneId === 'stat_trio_strip') return hasArr(p.stats, 2);
  if (sceneId === 'chain_weakest_link') return hasArr(p.links, 2);
  if (sceneId === 'quote_verdict_spotlight') return hasStr(p.quote);
  if (sceneId === 'evidence_timeline_grid') return hasArr(p.events, 2);
  if (sceneId === 'cost_vs_penalty_bars') return hasStr(p.gainLabel) || hasStr(p.costLabel);
  if (sceneId === 'pressure_funnel_card') return hasArr(p.steps, 2);
  if (sceneId === 'shadow_actor_hierarchy') return hasStr(p.topActor) || hasStr(p.bottomTarget);
  if (sceneId === 'warning_rule_callout') return hasStr(p.headline);
  return true;
}

// ============================================================================
// V5.0 CENTRAL SEMANTIC INTEGRITY AUDITOR (validateSceneSemantics)
// ============================================================================

const BARE_TR_SUFFIX_OR_PARTICLE = new Set([
  'ye', 'ya', 'da', 'de', 'ta', 'te', 'nın', 'nin', 'nun', 'nün', 'ın', 'in', 'un', 'ün',
  'dan', 'den', 'tan', 'ten', 'la', 'le', 've', 'ile', 'için', 'ama', 'fakat', 'ancak',
  'bir', 'bu', 'şu', 'o', 'ki', 'mi', 'mı', 'mu', 'mü', 'ne', 'en', 'çok', 'daha', 'bile',
  'veya', 'ya', 'hem', 'gibi', 'kadar', 'olarak', 'olan', 'the', 'and', 'for', 'of', 'to', 'in',
]);

const PSYCH_MANIPULATION_CTX_RX =
  /(?:psikoloji|manipül|aciliyet|acele|panik|korku|kolay\s+(?:para|kazanç|gelir)|komisyon\s+vaad|zahmetsiz|güven|mantık|dikkat|yorgun|baskı|tetikle|ikna|kandır|tuzak|hırs|heyecan|stres|kaygı|urgency|fear|panic|psych|manipul|bait|trust|cognitive)/iu;

const REAL_PERCENT_OR_RATIO_RX =
  /(?:%\s*\d|\d\s*%|yüzde\s+\d|\boran[ıiuü]?\b|\byarıs[ıi]\b|\bçeyrek\b|\bonda\s+\w+|\büçte\s+\w+|\bpercent\b|\bratio\b|\bhalf\b)/iu;

const MULTI_SLOT_SCENE_IDS = new Set([
  'consequence_cascade',
  'timeline_horizontal_steps',
  'cause_effect_chain',
  'checklist_shield_rules',
  'funnel_breakdown',
  'stat_trio_strip',
  'chain_weakest_link',
  'entity_network_radar',
  'spotlight_dossier_profile',
  'risk_multiplier_bars',
  'bank_ledger_freeze',
  'psych_trigger_meter',
  'evidence_timeline_grid',
  'pressure_funnel_card',
]);

function normalizeSemTokens(text) {
  return String(text || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-zçğıöşü0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function isEmptyOrNumericSlot(val) {
  const s = String(val || '').trim();
  if (s.length < 2) return true;
  if (/^0?\d+[.)]?$/.test(s)) return true;
  return !/[a-zA-ZçğıöşüÇĞİÖŞÜ]{2,}/.test(s);
}

function computeSideOverlap(leftText, rightText) {
  const lClean = String(leftText || '').trim().toLocaleLowerCase('tr-TR');
  const rClean = String(rightText || '').trim().toLocaleLowerCase('tr-TR');
  if (!lClean || !rClean) return 0;
  if (lClean === rClean) return 1;
  const lToks = normalizeSemTokens(lClean).filter((w) => w.length >= 2 && !SPOILER_STOP_WORDS.has(w));
  const rToks = normalizeSemTokens(rClean).filter((w) => w.length >= 2 && !SPOILER_STOP_WORDS.has(w));
  if (lToks.length === 0 || rToks.length === 0) return lClean === rClean ? 1 : 0;
  const lSet = new Set(lToks);
  const rSet = new Set(rToks);
  let shared = 0;
  for (const t of lSet) if (rSet.has(t)) shared++;
  return shared / Math.max(1, Math.min(lSet.size, rSet.size));
}

function extractSlotLabelList(template, props = {}) {
  const p = props && typeof props === 'object' ? props : {};
  const sid = template === 'custom_scene' ? String(p.sceneId || '').trim() : template;
  const list = [];
  const pushText = (item) => {
    if (typeof item === 'string') list.push(item.trim());
    else if (item && typeof item === 'object') {
      list.push(String(item.title || item.label || item.text || '').trim());
    } else {
      list.push('');
    }
  };
  if (sid === 'cause_effect_chain') {
    const raw = Array.isArray(p.steps) && p.steps.length ? p.steps : [p.step1, p.step2, p.step3].filter((x) => x !== undefined);
    raw.forEach(pushText);
  } else if (Array.isArray(p.steps)) p.steps.forEach(pushText);
  else if (Array.isArray(p.effects)) p.effects.forEach(pushText);
  else if (Array.isArray(p.rules)) p.rules.forEach(pushText);
  else if (Array.isArray(p.stages)) p.stages.forEach(pushText);
  else if (Array.isArray(p.stats)) p.stats.forEach((s) => list.push(String(s?.label || s?.title || '').trim()));
  else if (template === 'evidence_board' && Array.isArray(p.nodes)) p.nodes.forEach(pushText);
  else if (Array.isArray(p.links)) p.links.forEach(pushText);
  else if (Array.isArray(p.nodes)) p.nodes.forEach(pushText);
  else if (Array.isArray(p.signals)) p.signals.forEach(pushText);
  else if (Array.isArray(p.bars)) p.bars.forEach(pushText);
  else if (Array.isArray(p.rows)) p.rows.forEach(pushText);
  else if (Array.isArray(p.triggers)) p.triggers.forEach(pushText);
  else if (Array.isArray(p.events)) p.events.forEach(pushText);
  else if (Array.isArray(p.hiddenNodes)) p.hiddenNodes.forEach(pushText);
  else if (Array.isArray(p.hiddenLayers)) p.hiddenLayers.forEach(pushText);
  else if (Array.isArray(p.items)) p.items.forEach(pushText);
  return { sid, labels: list };
}

const DANGLING_TR_DATIVE_END_RX =
  /\b(?:nakde|liraya|paraya|hesaba|hesabına|kartına|adresine|ekrana|karakola|savcılığa|tuzağa|bankaya|cüzdanına|borsaya|adrese|sisteme|ağa|suça|cezaya|mahkemeye|polise)$/iu;

const DANGLING_TR_TAIL_WORDS = new Set([
  'olan', 'eden', 'yapan', 'alan', 'veren', 'gelen', 'giden', 'kalan', 'dönen', 'akan', 'çıkan', 'giren',
  'için', 'ile', 'gibi', 'kadar', 'doğru', 'karşı', 'üzere', 'göre', 'rağmen',
  've', 'veya', 'ya', 'ama', 'fakat', 'ancak', 'oysa', 'çünkü', 'bir', 'bu', 'şu', 'o', 'her', 'tüm', 'bütün',
  'kendi', 'benim', 'senin', 'onun', 'bizim', 'sizin', 'onların', 'birkaç', 'sadece', 'yalnızca', 'diğer', 'başka', 'aynı',
  'günlük', 'aylık', 'yıllık', 'haftalık', 'saatlik', 'dakikalık', 'anlık', 'kiralık', 'sahte', 'yeni', 'eski', 'küçük', 'büyük', 'ağır', 'gizli', 'sözde',
]);

const SAFE_GENITIVE_LOOKALIKES = new Set([
  'yarın', 'kadın', 'yakın', 'kalın', 'altın', 'basın', 'yayın', 'sakın', 'akın',
  'beyin', 'zemin', 'metin', 'derin', 'serin', 'kesin', 'emin', 'uzun', 'oyun', 'bütün',
  'tütün', 'bugün', 'düğün', 'ürün', 'milyon', 'trilyon', 'kanun', 'sorun', 'yogun', 'yoğun',
]);

/**
 * V5.0.1 NO_TRUNCATED_CLAUSE detector:
 * Catches Turkish graphic card titles / subtitles cut mid-phrase (dangling -lik/-ların/-ını/dative/conditional subject)
 * while allowing complete conceptual 2-5 word headlines ("En Zayıf Halka: Nakde Çevirmek", "Kendi Hesabı → 5 Dk'da Tespit").
 */
export function isTruncatedTurkishClause(text = '') {
  const raw = String(text || '').trim().replace(/[.!?…,"'”’)\]]+$/g, '').trim();
  if (!raw) return false;
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  const lastRaw = words[words.length - 1];
  const lastNorm = lastRaw.toLocaleLowerCase('tr-TR').replace(/^["'“(]+|["'”),.;:!?…]+$/g, '');
  if (!lastNorm) return false;

  // 1) Dangling numeric/apostrophe -lik/-lık/-luk/-lük adjective modifier (e.g. "15 TL'lik", "3 yıllık")
  if (/(?:'|’|\d+)(?:lık|lik|luk|lük)$/iu.test(lastNorm)) return true;

  // 2) Dangling participle / postposition / bare modifier tail
  if (DANGLING_TR_TAIL_WORDS.has(lastNorm)) return true;

  // 3) Dangling genitive tamlayan (-ların/-lerin/-nın/-nin/-nun/-nün) waiting for its possessed noun ("Modern siber suçların")
  if (!SAFE_GENITIVE_LOOKALIKES.has(lastNorm) && /[a-zçğıöşü]{2,}(?:ların|lerin|nın|nin|nun|nün)$/iu.test(lastNorm)) {
    return true;
  }

  // 4) Dangling possessive+accusative direct object (-ını/-ini/-unu/-ünü/-sını/-sini) waiting for a verb ("Kendi adını", "Kendi hesabını")
  if (/[a-zçğıöşü]{2,}(?:ını|ini|unu|ünü|sını|sini|sunu|sünü)$/iu.test(lastNorm)) {
    return true;
  }

  // 5) Dangling unfinished dative target ("...birkaç bin liraya", "...yakalanmadan nakde")
  if (DANGLING_TR_DATIVE_END_RX.test(lastNorm)) return true;

  // 6) Unfinished conditional clause ending on a bare subject with no verb/outcome ("Kendi hesabını kullanırsa polis")
  if (!/[→:–—]/.test(raw)) {
    const condIdx = words.findIndex((w, i) =>
      i < words.length - 1 &&
      /[a-zçğıöşü]{3,}(?:arsa|erse|ırsa|irse|ursa|ürse|yorsa|yörse|masa|mese)$/iu.test(
        w.toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü]/gi, '')
      )
    );
    if (condIdx >= 0) {
      const afterCond = words.slice(condIdx + 1).join(' ').toLocaleLowerCase('tr-TR');
      const hasOutcomeOrVerb =
        /(?:tespit|bloke|ceza|hapis|dava|risk|suç|kayıt|iz|sonuç|alarm|uyarı|iade|iptal)$/iu.test(lastNorm) ||
        /[a-zçğıöşü]{3,}(?:ır|ir|ur|ür|ar|er|yor|dı|di|du|dü|tı|ti|tu|tü|mış|miş|muş|müş|mak|mek|ma|me|maz|mez|acak|ecek)$/iu.test(lastNorm) ||
        afterCond.split(/\s+/).length >= 4;
      if (!hasOutcomeOrVerb) return true;
    }
  }

  return false;
}

function collectBoxTextsForTruncationCheck(template, props = {}) {
  const p = props && typeof props === 'object' ? props : {};
  const texts = [];
  const add = (v) => {
    if (typeof v === 'string' && v.trim().length >= 3) texts.push(v.trim());
  };
  const { labels } = extractSlotLabelList(template, p);
  labels.forEach(add);
  // Also check explicit card titles/sides on structured infographics (not raw verbatim quotes/kinetic text)
  if (template === 'evidence_board') {
    add(p.title);
  }
  if (template === 'custom_scene') {
    [
      p.title, p.beforeTitle, p.afterTitle, p.lightLabel, p.heavyLabel,
      p.gainLabel, p.costLabel, p.centerTitle, p.exposedTarget, p.topActor, p.bottomTarget,
      p.situation, p.wrongDetail, p.rightDetail, p.surfaceLabel, p.headline,
      p.trigger?.title, p.hub?.title,
    ].forEach(add);
    if (Array.isArray(p.mythPoints)) p.mythPoints.forEach(add);
    if (Array.isArray(p.factPoints)) p.factPoints.forEach(add);
  }
  return texts;
}

/**
 * V5.0.1 Central Semantic Integrity Validator:
 * Enforces 7 hard gates on EVERY scene before render:
 *  1. NO_WORD_SALAD: rejects word-by-word chopped sentence slots & bare TR inflection suffixes/particles
 *  2. NO_DUPLICATE_SIDES: rejects >=65% overlapping left/right comparison or before/after cards
 *  3. NO_FABRICATED_METRICS: rejects fabricated percentages on donut/psych gauges & unlabeled/fuzzy counters
 *  4. NO_EMPTY_SLOTS: rejects empty or number-only ("02", "03", "04") multi-slot cards
 *  5. NO_TRUNCATED_CLAUSE: rejects dangling half-cut Turkish phrases inside graphic card boxes
 *  6. NO_TOPIC_LEAK: rejects cross-topic cargo/15 TL leaks, forbidden placeholders & TR English labels
 *  7. NO_FORWARD_SPOILER: rejects premature future-scene quote/farewell leaks
 */
export function validateSceneSemantics(
  scene,
  sourceText = '',
  allScenes = [],
  index = 0,
  { lang = 'tr', fullScript = '' } = {}
) {
  const codes = [];
  const reasons = [];
  if (!scene || scene.template === 'broll_placeholder') {
    return { ok: true, codes, reasons };
  }

  const tpl = String(scene.template || '');
  const p = scene.props && typeof scene.props === 'object' ? scene.props : {};
  const sid = tpl === 'custom_scene' ? String(p.sceneId || '').trim() : tpl;
  const ex = normalizeEditorialText(sourceText || scene.scriptExcerpt || '');
  const srcTokens = normalizeSemTokens(ex);
  const addFail = (code, msg) => {
    if (!codes.includes(code)) codes.push(code);
    reasons.push(`${code}: ${msg}`);
  };

  // 1) NO_EMPTY_SLOTS & NO_WORD_SALAD
  const { labels } = extractSlotLabelList(tpl, p);
  const requiresMultiSlot =
    MULTI_SLOT_SCENE_IDS.has(sid) ||
    tpl === 'evidence_board' ||
    (sid === 'domino_chain_trigger' && labels.length > 0);

  if (requiresMultiSlot) {
    const validLabels = labels.filter((lbl) => !isEmptyOrNumericSlot(lbl));
    if (labels.length < 2 || validLabels.length < 2 || validLabels.length < labels.length) {
      addFail('NO_EMPTY_SLOTS', `${sid} has empty or number-only slots (${JSON.stringify(labels)})`);
    }
  }

  if (labels.length >= 2) {
    // 1a) Bare Turkish suffix / particle / stopword as standalone card title (e.g. "Ye", "De", "Ve")
    for (const lbl of labels) {
      const toks = normalizeSemTokens(lbl);
      if (toks.length === 1 && BARE_TR_SUFFIX_OR_PARTICLE.has(toks[0])) {
        addFail('NO_WORD_SALAD', `Bare suffix/particle "${lbl}" used as standalone slot in ${sid}`);
        break;
      }
    }

    // 1b) Sequential 1-word chopping straight from sourceText (e.g. ["Senin", "Hesaptan", "Para"], ["Türk", "Ceza", "Kanunu"], ["Usdt", "Ye", "Çevriliyor"])
    const singleTokItems = labels.map((lbl) => {
      const toks = normalizeSemTokens(lbl);
      return toks.length === 1 ? toks[0] : null;
    });
    const singleCount = singleTokItems.filter(Boolean).length;
    if (singleCount >= 2 && srcTokens.length >= 3) {
      // Find whether >= 2 consecutive single-word labels appear back-to-back in sourceText token order
      let consecutiveHits = 0;
      for (let i = 0; i < singleTokItems.length - 1; i++) {
        const w1 = singleTokItems[i];
        const w2 = singleTokItems[i + 1];
        if (!w1 || !w2) continue;
        for (let k = 0; k < srcTokens.length - 1; k++) {
          if (srcTokens[k] === w1 && (srcTokens[k + 1] === w2 || srcTokens[k + 2] === w2)) {
            consecutiveHits++;
            break;
          }
        }
      }
      if (consecutiveHits >= 2 || (singleTokItems.length === 2 && consecutiveHits >= 1 && singleCount === 2)) {
        addFail('NO_WORD_SALAD', `${sid} mechanically chopped consecutive words from sentence: ${JSON.stringify(labels)}`);
      }
    }
  }

  // 1c) V5.1 evidence_board strict conceptual clue guard: reject single-word title/sentence echoes & duplicate nodes!
  if (tpl === 'evidence_board') {
    const titleTokSet = new Set(normalizeSemTokens(p.title || ''));
    const nodeLabels = Array.isArray(p.nodes) ? p.nodes.map((n) => String(n?.label || '').trim()).filter(Boolean) : [];
    const distinctConceptual = new Set();
    let singleEchoCount = 0;
    for (const lbl of nodeLabels) {
      const toks = normalizeSemTokens(lbl);
      if (toks.length === 1 && (titleTokSet.has(toks[0]) || srcTokens.includes(toks[0]))) {
        singleEchoCount++;
      } else if (toks.length >= 2) {
        distinctConceptual.add(toks.join(' '));
      } else if (toks.length === 1) {
        distinctConceptual.add(toks[0]);
      }
    }
    if (singleEchoCount >= 1) {
      addFail('NO_WORD_SALAD', `evidence_board node echoes single word from title/sentence: ${JSON.stringify(nodeLabels)}`);
    } else if (distinctConceptual.size < 2) {
      addFail('NO_EMPTY_SLOTS', `evidence_board needs >= 2 distinct conceptual clues (got ${distinctConceptual.size})`);
    }
  }

  // 2) NO_DUPLICATE_SIDES
  const sidePairs = [];
  if (sid === 'before_after_state') {
    const l = `${p.beforeTitle || ''} ${p.beforeDetail || ''}`.trim();
    const r = `${p.afterTitle || ''} ${p.afterDetail || ''}`.trim();
    if (!l || !r) addFail('NO_EMPTY_SLOTS', 'before_after_state missing before or after side');
    else sidePairs.push(['before', l, 'after', r]);
  } else if (sid === 'versus_balance_scale') {
    const l = `${p.lightLabel || ''} ${p.lightValue || ''}`.trim();
    const r = `${p.heavyLabel || ''} ${p.heavyValue || ''}`.trim();
    if (!l || !r) addFail('NO_EMPTY_SLOTS', 'versus_balance_scale missing light or heavy side');
    else sidePairs.push(['light', l, 'heavy', r]);
  } else if (sid === 'myth_vs_fact_split') {
    const l = Array.isArray(p.mythPoints) && p.mythPoints.length ? p.mythPoints.join(' ') : String(p.mythTitle || '');
    const r = Array.isArray(p.factPoints) && p.factPoints.length ? p.factPoints.join(' ') : String(p.factTitle || '');
    if (!l.trim() || !r.trim()) addFail('NO_EMPTY_SLOTS', 'myth_vs_fact_split missing myth or fact points');
    else sidePairs.push(['myth', l, 'fact', r]);
  } else if (sid === 'decision_fork') {
    const l = String(p.wrongDetail || p.wrongTitle || '').trim();
    const r = String(p.rightDetail || p.rightTitle || '').trim();
    if (!l || !r) addFail('NO_EMPTY_SLOTS', 'decision_fork missing wrong or right branch');
    else sidePairs.push(['wrong', l, 'right', r]);
  } else if (sid === 'cost_vs_penalty_bars') {
    const l = `${p.gainLabel || ''} ${p.gainValue || ''}`.trim();
    const r = `${p.costLabel || ''} ${p.costValue || ''}`.trim();
    if (!l || !r) addFail('NO_EMPTY_SLOTS', 'cost_vs_penalty_bars missing gain or cost side');
    else sidePairs.push(['gain', l, 'cost', r]);
  } else if (tpl === 'versus_split') {
    const l = Array.isArray(p.left?.points) ? p.left.points.join(' ') : String(p.left?.heading || '');
    const r = Array.isArray(p.right?.points) ? p.right.points.join(' ') : String(p.right?.heading || '');
    if (l.trim() && r.trim()) sidePairs.push(['left', l, 'right', r]);
  } else if (tpl === 'before_after_wipe') {
    const l = `${p.before?.label || ''} ${p.before?.detail || ''}`.trim();
    const r = `${p.after?.label || ''} ${p.after?.detail || ''}`.trim();
    if (l && r) sidePairs.push(['before', l, 'after', r]);
  } else if (sid === 'pros_cons_matrix' || sid === 'split_screen_compare') {
    const l = Array.isArray(p.leftItems) ? p.leftItems.join(' ') : String(p.leftTitle || '');
    const r = Array.isArray(p.rightItems) ? p.rightItems.join(' ') : String(p.rightTitle || '');
    if (l.trim() && r.trim()) sidePairs.push(['left', l, 'right', r]);
  }

  for (const [kA, txtA, kB, txtB] of sidePairs) {
    const sim = computeSideOverlap(txtA, txtB);
    if (sim >= 0.65) {
      addFail('NO_DUPLICATE_SIDES', `${sid} duplicated ${kA} and ${kB} sides (${Math.round(sim * 100)}% overlap)`);
    }
  }

  // 3) NO_FABRICATED_METRICS
  if (sid === 'percentage_donut_gauge') {
    const pctNum = Number(String(p.percent ?? '').replace(/[^\d.]/g, ''));
    if (!Number.isFinite(pctNum) || pctNum <= 0 || !REAL_PERCENT_OR_RATIO_RX.test(ex)) {
      addFail('NO_FABRICATED_METRICS', `percentage_donut_gauge used without real spoken percentage/ratio in "${ex.slice(0, 60)}"`);
    }
  }
  if (sid === 'psych_trigger_meter') {
    const trigArr = Array.isArray(p.triggers) ? p.triggers : [];
    const hasPsychCtx = PSYCH_MANIPULATION_CTX_RX.test(ex);
    const hasSingleWordRandom = trigArr.some((tr) => {
      const toks = normalizeSemTokens(tr?.label || tr?.title || '');
      return toks.length === 1 && !/korku|panik|aciliyet|güven|hırs|baskı|stres|fear|panic|trust|greed|urgency/iu.test(toks[0]);
    });
    const hasFakeLadder =
      trigArr.length >= 2 &&
      trigArr.every((tr, idx) => Number(tr?.level) === 62 + idx * 16) &&
      hasSingleWordRandom;
    if (!hasPsychCtx || hasSingleWordRandom || hasFakeLadder) {
      addFail('NO_FABRICATED_METRICS', 'psych_trigger_meter used with non-psychological context or fabricated random-word levels');
    }
  }
  if (tpl === 'rolling_counter') {
    const hasLabel = Boolean(String(p.subtitle || p.label || p.topBadge || '').trim());
    const exactMetrics = extractMetricsFromSentence(ex);
    if (!hasLabel || exactMetrics.length === 0) {
      addFail('NO_FABRICATED_METRICS', 'Unlabeled or fuzzy rolling_counter');
    }
  }
  // V5.2: NEVER fabricate unspoken law article numbers (e.g. "MADDE 282") on legal_article_card!
  if (sid === 'legal_article_card') {
    const codeStr = String(p.code || '').trim();
    const codeNums = codeStr.match(/\d{2,}/g) || [];
    if (codeNums.length > 0) {
      const missingNum = codeNums.find((num) => !new RegExp(`(?<!\\d)${num}(?!\\d)`).test(ex));
      if (missingNum) {
        addFail(
          'NO_FABRICATED_METRICS',
          `legal_article_card fabricated unspoken law/article number "${missingNum}" in code "${codeStr}"`
        );
      }
    }
  }

  // 4) NO_TRUNCATED_CLAUSE (V5.0.1: reject dangling half-cut Turkish phrases in graphic boxes!)
  if (lang === 'tr' && tpl !== 'kinetic_beat' && tpl !== 'quote_card' && tpl !== 'callout_zoom' && tpl !== 'headline_card') {
    const boxTexts = collectBoxTextsForTruncationCheck(tpl, p);
    for (const bt of boxTexts) {
      if (isTruncatedTurkishClause(bt)) {
        addFail('NO_TRUNCATED_CLAUSE', `Truncated mid-phrase box title in ${sid}: "${bt}"`);
        break;
      }
    }
  }

  // 5) NO_TOPIC_LEAK (cargo/15 TL leaks, forbidden placeholders, TR English labels)
  const leakContext = fullScript || ex;
  const leakHit = hasForbiddenPlaceholderInProps(p, leakContext, lang);
  if (leakHit) {
    addFail('NO_TOPIC_LEAK', leakHit);
  } else {
    const serialized = JSON.stringify(p || {});
    if (ex && !/\bkargo\b/iu.test(ex) && !/\bkargo\b/iu.test(leakContext) && /\bkargo\b/iu.test(serialized)) {
      addFail('NO_TOPIC_LEAK', 'Hardcoded cargo/KARGO leak in non-cargo scene');
    }
    if (
      tpl === 'evidence_board' &&
      /\b(?:Primary Clue|Timestamped log|Hidden Link|Shared account|Missing Piece|Unverified source)\b/i.test(serialized)
    ) {
      addFail('NO_TOPIC_LEAK', 'Hardcoded English evidence_board placeholder leak detected');
    }
  }

  // 5) NO_FORWARD_SPOILER
  if (Array.isArray(allScenes) && allScenes.length > 0) {
    const spoilerHit = detectForwardSpoilerLeak(index, p, allScenes);
    if (spoilerHit) {
      addFail('NO_FORWARD_SPOILER', spoilerHit);
    }
  }

  return { ok: codes.length === 0, codes, reasons };
}

/**
 * V5.0 Stage-2 Semantic Integrity Auditor & 2-Round AI Self-Repair Pass:
 * Runs validateSceneSemantics (all 6 hard gates) + topic locks + cooldown + total plain-text <= 20% cap.
 * Sends rejected scenes with exact rejection codes/reasons to Gemini/Groq for up to 2 fast repair rounds,
 * validating every returned fix via validateSceneSemantics before accepting, and falling back safely to
 * clean kinetic_beat if still invalid (ZERO word-salad / ZERO broken cards guaranteed!).
 */
export async function auditAndRepairDirectorPlan(
  scenes = [],
  {
    lang = 'tr',
    tone = 'documentary',
    density = 'full',
    fullScript = '',
    geminiApiKey = '',
    groqApiKey = '',
    memoryPath = null,
    onLog = () => {},
    _mockRepairCaller = null,
  } = {}
) {
  const isTr = lang === 'tr';
  const safeTone = tone === 'story' || tone === 'investigative' ? tone : 'documentary';
  const isDocTone = safeTone !== 'story';
  const safeDensity = normalizeDensity(density);
  const repaired = scenes.map((s) => ({ ...s, props: s.props ? { ...s.props } : {} }));
  const scriptContext = fullScript || repaired.map((s) => s.scriptExcerpt || '').join(' ');

  const scanIssues = (list) => {
    const flagged = [];
    const customUses = new Map();

    for (let i = 0; i < list.length; i++) {
      const sc = list[i];
      if (!sc || sc.template === 'broll_placeholder') continue;
      const ex = normalizeEditorialText(sc.scriptExcerpt || '');
      const wc = ex.split(/\s+/).filter(Boolean).length;

      // 0) Central V5.0 Semantic Integrity Validator (all 6 rules!)
      const sem = validateSceneSemantics(sc, ex, list, i, { lang, fullScript: scriptContext });
      const reasons = [...sem.reasons];

      // 1) Core UI strict topic locks
      if (sc.template === 'browser_card' && !isUrlOrWebContext(ex)) {
        reasons.push('browser_card used without URL/web context');
      }
      if (sc.template === 'social_toast' && !isSmsOrMessagingContext(ex)) {
        reasons.push('social_toast (MESAJLAR) used without SMS/message/alert context');
      }
      if (sc.template === 'document_forensics' && (wc < 5 || !isDocumentForensicsContext(ex))) {
        reasons.push('document_forensics used on short fragment or non-document context');
      }
      if (sc.template === 'evidence_board' && !hasEnoughEvidenceBoardDetail(ex)) {
        reasons.push('evidence_board used on short/low-detail scene');
      }

      // 2) Custom scene completeness, topic locks, and cooldown >= 8 / max 2 / triangle & iceberg <= 1
      if (sc.template === 'custom_scene') {
        const sid = String(sc.props?.sceneId || '').trim();
        if (!ALLOWED_CUSTOM_SCENE_IDS.has(sid)) {
          reasons.push(`Unknown custom sceneId: ${sid}`);
        } else {
          if (!isCustomScenePropsComplete(sid, sc.props)) {
            reasons.push(`Missing required props for ${sid}`);
          }
          if (URL_WEB_ONLY_SCENE_IDS.has(sid) && !isUrlOrWebContext(ex)) {
            reasons.push(`URL scene ${sid} used without URL/website context`);
          }
          if (SMS_MSG_ONLY_SCENE_IDS.has(sid) && !isSmsOrMessagingContext(ex)) {
            reasons.push(`SMS scene ${sid} used without SMS/messaging context`);
          }
          if (sid === 'iceberg_hidden_layers' && !isIcebergContext(ex)) {
            reasons.push('iceberg_hidden_layers used without explicit iceberg/surface-vs-hidden context');
          }
          if (sid === 'verdict_stamp_card' && (isForbiddenVerdictScene(ex, i, list.length) || !isClaimDebunkContext(ex))) {
            reasons.push('verdict_stamp_card used outside claim/debunk context');
          }
          if (sid === 'leaking_pipe_money' && (i === 0 || !/(?:maaş|brüt|net\s+gelir|vergi\s+kesinti|bütçe|fatura|abonelik\s+gider|salary|gross.*net|tax\s+deduction|budget\s+leak)/iu.test(ex))) {
            reasons.push('leaking_pipe_money topic/opening violation');
          }
          // Global cooldown & max caps (except timeline_chapter_stamp & numbered_step_card)
          if (sid !== 'timeline_chapter_stamp' && sid !== 'numbered_step_card') {
            const prevUses = customUses.get(sid) || [];
            if ((sid === 'triangle_scam_diagram' || sid === 'iceberg_hidden_layers') && prevUses.length >= 1) {
              reasons.push(`${sid} exceeded max 1 per episode`);
            } else if (prevUses.length >= 2) {
              reasons.push(`${sid} exceeded max 2 per episode`);
            } else if (prevUses.some((pIdx) => Math.abs(i - pIdx) < CUSTOM_SCENE_COOLDOWN)) {
              reasons.push(`${sid} violated cooldown >= ${CUSTOM_SCENE_COOLDOWN} scenes`);
            }
            prevUses.push(i);
            customUses.set(sid, prevUses);
          }
        }
      }

      if (reasons.length > 0) {
        flagged.push({ index: i, reasons, codes: sem.codes });
      }
    }

    // 3) V5.0 Total Plain-Text Cap (kinetic_beat + quote_card + headline_card <= 20%, max 1 consecutive)
    if (safeDensity === 'full' && isDocTone && list.length >= 6) {
      const flaggedSet = new Set(flagged.map((f) => f.index));
      const isPlainCard = (s) => s?.template === 'kinetic_beat' || s?.template === 'quote_card' || s?.template === 'headline_card';
      let plainStreak = 0;
      for (let i = 0; i < list.length; i++) {
        if (isPlainCard(list[i])) {
          plainStreak++;
          const wc = String(list[i]?.scriptExcerpt || '').split(/\s+/).filter(Boolean).length;
          if (plainStreak > 1 && wc >= 6 && !flaggedSet.has(i)) {
            flagged.push({ index: i, reasons: ['Consecutive plain-text card (>1): upgrade to conceptual Pack E/D visual'], codes: ['PLAIN_STREAK'] });
            flaggedSet.add(i);
            plainStreak = 0;
          }
        } else {
          plainStreak = 0;
        }
      }

      const maxPlain = Math.max(1, Math.floor(list.length * 0.20));
      const plainList = list
        .map((s, idx) => ({ idx, s, wc: String(s.scriptExcerpt || '').split(/\s+/).filter(Boolean).length }))
        .filter(({ idx, s }) => isPlainCard(s) && !flaggedSet.has(idx));
      let excess = plainList.length - maxPlain;
      if (excess > 0) {
        plainList.sort((a, b) => b.wc - a.wc);
        for (const item of plainList) {
          if (excess <= 0) break;
          if (item.wc < 6) continue;
          flagged.push({ index: item.idx, reasons: ['Excess plain-text ratio (>20%): upgrade to conceptual Pack E/D visual'], codes: ['PLAIN_RATIO'] });
          flaggedSet.add(item.idx);
          excess--;
        }
      }
    }

    return { flagged, customUses };
  };

  const firstAudit = scanIssues(repaired);
  if (firstAudit.flagged.length === 0) {
    return { scenes: repaired, repairCount: 0, llmRepairedCount: 0, issuesFound: 0 };
  }

  let llmRepairedCount = 0;
  const repairCaller =
    _mockRepairCaller ||
    (geminiApiKey || groqApiKey
      ? (prompt, meta) => callLlmWithFallback(prompt, { geminiApiKey, groqApiKey })
      : null);

  // V5.0 Up to 2 fast AI Self-Repair rounds with exact rejection codes & BAD vs. GOOD examples!
  if (repairCaller) {
    for (let round = 1; round <= 2; round++) {
      const curAudit = round === 1 ? firstAudit : scanIssues(repaired);
      if (curAudit.flagged.length === 0) break;
      try {
        onLog(
          isTr
            ? `[AI Yönetmen Pro V5.0] Semantik Denetçi Tur ${round}/2: ${curAudit.flagged.length} sahne onarılıyor...`
            : `[AI Director Pro V5.0] Semantic Auditor Round ${round}/2: repairing ${curAudit.flagged.length} scene(s)...`
        );
        const repairItems = curAudit.flagged.slice(0, 18).map((f) => {
          const sc = repaired[f.index];
          return {
            sceneIndex: f.index,
            id: sc.id || `scene_${String(f.index + 1).padStart(2, '0')}`,
            text: String(sc.scriptExcerpt || ''),
            rejectedTemplate: sc.template === 'custom_scene' ? `custom_scene:${sc.props?.sceneId || ''}` : sc.template,
            rejectionReasons: f.reasons,
          };
        });
        const repairMemoryBlock = buildMemoryPromptBlock({
          sceneTexts: repairItems.map((it) => it.text),
          lang: isTr ? 'tr' : 'en',
          maxRules: 10,
          maxCorrections: 4,
          maxGoodExamples: 2,
          memoryPath,
        });
        const repairMemorySection = repairMemoryBlock ? `\n${repairMemoryBlock}\n` : '';
        const repairPrompt = `You are a strict V5.1 documentary QA editor fixing ONLY the rejected scenes below (Repair Round ${round}/2).
For EVERY sceneIndex in REJECTED_SCENES, fix the exact rejectionReasons by choosing a CLEAN, TOPIC-SAFE Pack E or Pack D infographic via template="custom_scene" (${UNIVERSAL_HIGH_IMPACT_IDS.join(', ')}) with genuine conceptual ${isTr ? 'Turkish' : 'English'} props taken EXCLUSIVELY from THAT scene's own "text" field!
STRICT SEMANTIC RULES:
- NO_WORD_SALAD: NEVER chop words sequentially ("Senin/Hesaptan/Para", "Usdt/Ye/Çevriliyor", "Türk/Ceza/Kanunu") or echo single title words in evidence_board. Instead synthesize real conceptual labels (e.g. ["Ara Hesaplar", "P2P Kripto", "USDT", "Soğuk Cüzdan"]).
- NO_DUPLICATE_SIDES: left and right sides MUST be genuinely different (<65% overlap).
- NO_FABRICATED_METRICS: NEVER invent percentages on percentage_donut_gauge or random-word bars on psych_trigger_meter.
- NO_EMPTY_SLOTS: EVERY slot must have a meaningful phrase (never "02", "03", "04").
- NO_TRUNCATED_CLAUSE: NEVER put half-cut Turkish fragments ("Modern siber suçların", "Kendi adını", "15 TL'lik", "...nakde", "...kullanırsa polis") in card titles — write complete 2-5 word conceptual headlines ("En Zayıf Halka: Nakde Çevirmek", "Kendi Hesabı → 5 Dk'da Tespit").
- NO_TOPIC_LEAK & NO_FORWARD_SPOILER: NEVER use "KARGO BİLGİ", "15 TL işlem", "KEY TAKEAWAY", "DATA BREAKDOWN", "BEFORE", "AFTER", "Bağlantılı İz", or future-scene quotes.
- If a scene is too short for a multi-slot infographic, use "warning_rule_callout", "quote_verdict_spotlight", "legal_article_card", or "kinetic_beat".
${repairMemorySection}
REJECTED_SCENES:
${JSON.stringify(repairItems, null, 2)}

Reply strictly in valid JSON:
{ "scenes": [{ "sceneIndex": 0, "id": "scene_01", "template": "custom_scene", "props": { "sceneId": "..." }, "aiReason": "..." }] }`;

        const res = await repairCaller(repairPrompt, { isSelfRepair: true, round, flaggedCount: repairItems.length });
        const aiFixed = Array.isArray(res?.scenes) ? res.scenes : [];
        const flaggedIndexSet = new Set(repairItems.map((x) => x.sceneIndex));
        let roundFixes = 0;
        for (const fix of aiFixed) {
          const idx = Number(fix?.sceneIndex);
          if (!flaggedIndexSet.has(idx) || !repaired[idx]) continue;
          const tpl = ALLOWED_TEMPLATES.has(fix.template) ? fix.template : null;
          if (!tpl) continue;
          const nextProps = fix.props && typeof fix.props === 'object' ? { ...fix.props } : {};
          const candScene = { template: tpl, props: nextProps, scriptExcerpt: repaired[idx].scriptExcerpt };
          const semCheck = validateSceneSemantics(candScene, repaired[idx].scriptExcerpt, repaired, idx, {
            lang,
            fullScript: scriptContext,
          });
          if (!semCheck.ok) continue;
          if (tpl === 'social_toast' && !isSmsOrMessagingContext(repaired[idx].scriptExcerpt)) continue;
          if (tpl === 'document_forensics' && !isDocumentForensicsContext(repaired[idx].scriptExcerpt)) continue;
          if (tpl === 'evidence_board' && !hasEnoughEvidenceBoardDetail(repaired[idx].scriptExcerpt)) continue;
          if (tpl === 'custom_scene') {
            const sid = String(nextProps.sceneId || '').trim();
            if (!ALLOWED_CUSTOM_SCENE_IDS.has(sid) || !isCustomScenePropsComplete(sid, nextProps)) continue;
            if (URL_WEB_ONLY_SCENE_IDS.has(sid) && !isUrlOrWebContext(repaired[idx].scriptExcerpt)) continue;
            if (SMS_MSG_ONLY_SCENE_IDS.has(sid) && !isSmsOrMessagingContext(repaired[idx].scriptExcerpt)) continue;
            if (sid === 'iceberg_hidden_layers' && !isIcebergContext(repaired[idx].scriptExcerpt)) continue;
          }
          repaired[idx].template = tpl;
          repaired[idx].props = nextProps;
          repaired[idx].aiReason = String(fix.aiReason || (isTr ? `AI Self-Repair Tur ${round}` : `AI Self-Repair Round ${round}`));
          llmRepairedCount++;
          roundFixes++;
        }
        if (roundFixes === 0) break;
      } catch {
        break;
      }
    }
  }

  // Deterministic final safety pass: ONLY accepts candidates passing validateSceneSemantics!
  // If no infographic genuinely passes semantic gates, falls back cleanly to kinetic_beat (ZERO broken cards!).
  const secondAudit = scanIssues(repaired);
  let detRepaired = 0;
  if (secondAudit.flagged.length > 0) {
    const flaggedSet = new Set(secondAudit.flagged.map((f) => f.index));
    const activeCustomUses = new Map();
    for (let i = 0; i < repaired.length; i++) {
      if (flaggedSet.has(i)) continue;
      const sc = repaired[i];
      if (sc?.template === 'custom_scene' && sc.props?.sceneId) {
        const sid = sc.props.sceneId;
        const arr = activeCustomUses.get(sid) || [];
        arr.push(i);
        activeCustomUses.set(sid, arr);
      }
    }

    let poolCursor = 0;
    for (const item of secondAudit.flagged) {
      const idx = item.index;
      const sc = repaired[idx];
      const ex = normalizeEditorialText(sc?.scriptExcerpt || '');
      const wc = ex.split(/\s+/).filter(Boolean).length;
      const isOnlyPlainRatioFlag = item.codes?.every((c) => c === 'PLAIN_STREAK' || c === 'PLAIN_RATIO') && item.reasons.every((r) => /plain-text/i.test(r));
      let fixed = false;

      if (isDocTone && wc >= 4) {
        const repairCandidates = [...UNIVERSAL_HIGH_IMPACT_IDS, 'contract_clause_zoom', 'magnifying_glass_scan'];
        for (let off = 0; off < repairCandidates.length; off++) {
          const candId = repairCandidates[(poolCursor + off) % repairCandidates.length];
          const prevUses = activeCustomUses.get(candId) || [];
          if (prevUses.length >= 2) continue;
          if (prevUses.some((pIdx) => Math.abs(idx - pIdx) < CUSTOM_SCENE_COOLDOWN)) continue;
          if (candId === 'magnifying_glass_scan' && !hasEnoughMagnifierDetail(ex)) continue;
          const built = buildCustomScenePropsForText(candId, ex, { lang });
          const semCheck = validateSceneSemantics(
            { template: 'custom_scene', props: built },
            ex,
            repaired,
            idx,
            { lang, fullScript: scriptContext }
          );
          if (isCustomScenePropsComplete(candId, built) && semCheck.ok) {
            sc.template = 'custom_scene';
            sc.props = { ...built, theme: sc.props?.theme || 'dark_slate', lang, tone: safeTone };
            sc.aiReason = isTr
              ? `V5.0 Semantik Denetçi onarımı → ${candId}`
              : `V5.0 Semantic Auditor repair → ${candId}`;
            prevUses.push(idx);
            activeCustomUses.set(candId, prevUses);
            poolCursor = (poolCursor + off + 1) % repairCandidates.length;
            fixed = true;
            detRepaired++;
            break;
          }
        }
        if (!fixed && hasEnoughEvidenceBoardDetail(ex) && isCooldownSafe(repaired, idx, 'evidence_board', 3)) {
          const ebProps = buildGroundedEvidenceBoard(ex, lang);
          if (validateSceneSemantics({ template: 'evidence_board', props: ebProps }, ex, repaired, idx, { lang, fullScript: scriptContext }).ok) {
            sc.template = 'evidence_board';
            sc.props = { ...ebProps, theme: sc.props?.theme || 'dark_slate', lang, tone: safeTone };
            sc.aiReason = isTr ? 'V5.0 Semantik Denetçi onarımı → evidence_board' : 'V5.0 Semantic Auditor repair → evidence_board';
            fixed = true;
            detRepaired++;
          }
        }
      }

      if (!fixed && !isOnlyPlainRatioFlag) {
        sc.template = 'kinetic_beat';
        sc.props = {
          ...buildGroundedKineticBeat(ex),
          theme: sc.props?.theme || 'dark_slate',
          lang,
          tone: safeTone,
        };
        sc.aiReason = isTr ? 'V5.0 Semantik Denetçi güvenli yedek → Kinetik Tipografi' : 'V5.0 Semantic Auditor safe fallback → Kinetic Beat';
        detRepaired++;
      }
    }
  }

  return {
    scenes: repaired,
    repairCount: llmRepairedCount + detRepaired,
    llmRepairedCount,
    issuesFound: firstAudit.flagged.length,
  };
}

/**
 * Validates that a returned Gemini scene object strictly matches its assigned sceneIndex
 * and does NOT contain hallucinated/cross-scene shifted content.
 */
function mapAndValidateChunkResponse(aiList, chunkScenes, fullScenes, localEvals) {
  const expectedIndices = new Set(chunkScenes.map((s) => s.sceneIndex));
  const bySceneIndex = new Map();

  for (const item of aiList) {
    if (!item || typeof item !== 'object') continue;
    let idx = Number.isInteger(Number(item.sceneIndex)) ? Number(item.sceneIndex) : -1;
    // Also allow strict match by exact scene id ("scene_14") if sceneIndex omitted, NEVER blind positional shift!
    if (!expectedIndices.has(idx) && typeof item.id === 'string') {
      const idMatch = chunkScenes.find((s) => s.id === item.id);
      if (idMatch) idx = idMatch.sceneIndex;
    }
    if (!expectedIndices.has(idx) || bySceneIndex.has(idx)) continue;

    const tpl = ALLOWED_TEMPLATES.has(item.template) ? item.template : null;
    if (!tpl) continue;

    const targetScene = fullScenes[idx];
    const prevExcerpt = idx > 0 ? fullScenes[idx - 1]?.scriptExcerpt || '' : '';
    const check = isSceneGroundedInContext(tpl, item.props || {}, targetScene.scriptExcerpt || '', prevExcerpt);
    if (!check.ok) continue;

    bySceneIndex.set(idx, {
      ...targetScene,
      sceneIndex: idx,
      template: tpl,
      props: tpl === 'broll_placeholder' ? {} : item.props && typeof item.props === 'object' ? item.props : {},
      aiReason: String(item.aiReason || '').trim(),
      brollHint: tpl === 'broll_placeholder' ? String(item.brollHint || '').trim() : '',
      _priorityScore: localEvals[idx]?.best?.score || 78,
    });
  }

  const missingScenes = chunkScenes.filter((s) => !bySceneIndex.has(s.sceneIndex));
  return { matchedMap: bySceneIndex, missingScenes };
}

/**
 * Priority 1: Chunked Gemini Flash LLM Auto-Director (14 scenes/chunk + strict sceneIndex lock + 1x targeted retry).
 */
async function runGeminiAutoDirector(
  scenes,
  availableLogos = [],
  apiKey,
  { lang = 'en', density = 'full', tone = 'documentary', illustrativeMix = 'balanced', themePolicy = 'act_blocks', autoMascot = false, memoryPath = null, onLog = () => {}, _mockChunkCaller = null } = {}
) {
  const isTr = lang === 'tr';
  const safeDensity = normalizeDensity(density);
  const safeTone = tone === 'story' || tone === 'investigative' ? tone : 'documentary';
  const safeMix = normalizeIllustrativeMix(illustrativeMix, safeTone);
  const safeThemePolicy = normalizeThemePolicy(themePolicy);
  const indexedScenes = scenes.map((sc, idx) => ({
    ...sc,
    sceneIndex: idx,
    id: sc.id || `scene_${String(idx + 1).padStart(2, '0')}`,
    scriptExcerpt: normalizeEditorialText(sc.scriptExcerpt || ''),
  }));

  const fullScript = indexedScenes.map((s) => s.scriptExcerpt).join(' ');
  const videoSummary = buildVideoSummary(indexedScenes);
  const localEvals = indexedScenes.map((sc, idx) =>
    evaluateSceneLocally(sc, availableLogos, {
      prevExcerpt: idx > 0 ? indexedScenes[idx - 1]?.scriptExcerpt || '' : '',
      lang,
      tone: safeTone,
      illustrativeMix: safeMix,
    })
  );

  // Split into contextual chunks of 20 scenes whenever total > 24 (prevents output token truncation while keeping rich context!)
  const chunkSize = indexedScenes.length > 24 ? GEMINI_CHUNK_SIZE : indexedScenes.length;
  const chunks = [];
  for (let i = 0; i < indexedScenes.length; i += chunkSize) {
    chunks.push(indexedScenes.slice(i, i + chunkSize));
  }

  const groqApiKey = String(process.env.GROQ_API_KEY || '').trim();
  const caller = _mockChunkCaller || ((prompt) => callLlmWithFallback(prompt, { geminiApiKey: apiKey, groqApiKey }));
  const finalByIndex = new Map();
  let last3Templates = [];
  let lastFamily = null;
  let usedModel = 'gemini-flash';
  let succeededChunks = 0;
  let retryCount = 0;

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const chunk = chunks[cIdx];
    if (chunks.length > 1) {
      onLog(
        isTr
          ? `[AI Yönetmen] Paket ${cIdx + 1}/${chunks.length} planlanıyor (sahneler ${chunk[0].sceneIndex + 1}–${chunk[chunk.length - 1].sceneIndex + 1})...`
          : `[AI Director] Planning chunk ${cIdx + 1}/${chunks.length} (scenes ${chunk[0].sceneIndex + 1}–${chunk[chunk.length - 1].sceneIndex + 1})...`
      );
    }

    // Stage 1: Fast deterministic family classification with soft consecutive-family diversity, tone & illustrativeMix
    const stage1 = classifyChunkFamilies(chunk, localEvals, {
      density: safeDensity,
      prevFamily: lastFamily,
      tone: safeTone,
      illustrativeMix: safeMix,
    });
    lastFamily = stage1.lastFamily;

    const prompt = buildGeminiChunkPrompt({
      chunkScenes: chunk,
      allScenes: indexedScenes,
      familyAssignments: stage1.assignments,
      videoSummary,
      previousLast3Templates: last3Templates,
      availableLogos,
      lang,
      density: safeDensity,
      tone: safeTone,
      illustrativeMix: safeMix,
      autoMascot,
      chunkNumber: cIdx + 1,
      totalChunks: chunks.length,
      memoryPath,
    });

    try {
      const res = await caller(prompt, {
        chunkIndex: cIdx,
        chunkScenes: chunk,
        familyAssignments: stage1.assignments,
        isRetry: false,
      });
      usedModel = res.model || usedModel;
      succeededChunks++;

      const { matchedMap, missingScenes } = mapAndValidateChunkResponse(res.scenes, chunk, indexedScenes, localEvals);
      for (const [k, v] of matchedMap.entries()) finalByIndex.set(k, v);

      // Targeted 1x retry ONLY for missing/unmatched sceneIndex items in this chunk!
      if (missingScenes.length > 0 && missingScenes.length < chunk.length) {
        retryCount++;
        try {
          const retryPrompt = buildGeminiChunkPrompt({
            chunkScenes: missingScenes,
            allScenes: indexedScenes,
            familyAssignments: stage1.assignments,
            videoSummary,
            previousLast3Templates: last3Templates,
            availableLogos,
            lang,
            density: safeDensity,
            tone: safeTone,
            illustrativeMix: safeMix,
            autoMascot,
            chunkNumber: cIdx + 1,
            totalChunks: chunks.length,
            memoryPath,
          });
          const retryRes = await caller(retryPrompt, {
            chunkIndex: cIdx,
            chunkScenes: missingScenes,
            familyAssignments: stage1.assignments,
            isRetry: true,
          });
          const retryMapped = mapAndValidateChunkResponse(retryRes.scenes, missingScenes, indexedScenes, localEvals);
          for (const [k, v] of retryMapped.matchedMap.entries()) finalByIndex.set(k, v);
        } catch {
          // Remaining missing scenes cleanly fall back to non-chopper narrative cards below
        }
      }
    } catch (err) {
      if (chunks.length === 1) throw err;
      onLog(
        isTr
          ? `[AI Yönetmen] Paket ${cIdx + 1} hatası (${err.message}) → Yalnızca bu paket temiz anlatı fallback'ine alındı.`
          : `[AI Director] Chunk ${cIdx + 1} failed (${err.message}) → Clean narrative fallback applied for this chunk only.`
      );
    }

    // Track last 3 non-broll templates from this chunk to feed cooldown continuity into next chunk
    const chunkTpls = [];
    for (const s of chunk) {
      const chosen = finalByIndex.get(s.sceneIndex);
      if (chosen && chosen.template !== 'broll_placeholder') {
        chunkTpls.push(chosen.template);
      }
    }
    if (chunkTpls.length > 0) {
      last3Templates = [...last3Templates, ...chunkTpls].slice(-TEMPLATE_COOLDOWN);
    }
  }

  if (succeededChunks === 0) {
    throw new Error('All Gemini chunks failed.');
  }

  // Merge strictly by 0..N-1 sceneIndex (missing indices use clean non-chopper narrative fallback)
  const merged = indexedScenes.map((sc, idx) => {
    const matched = finalByIndex.get(idx);
    if (matched) return matched;
    const ev = localEvals[idx];
    const safePick =
      (ev?.candidates || []).find((c) => SAFE_NARRATIVE_TEMPLATES.includes(c.template)) || {
        template: 'kinetic_beat',
        props: buildGroundedKineticBeat(sc.scriptExcerpt),
        aiReason: isTr ? 'Temiz anlatı fallback (Kinetik Tipografi)' : 'Clean narrative fallback (Kinetic Beat)',
      };
    return {
      ...sc,
      sceneIndex: idx,
      template: safeDensity === 'full' ? safePick.template : 'broll_placeholder',
      props: safeDensity === 'full' ? safePick.props : {},
      aiReason: safeDensity === 'full' ? safePick.aiReason : ev.placeholderReason,
      brollHint: safeDensity === 'full' ? '' : ev.brollHint,
      _priorityScore: 68,
    };
  });

  const guarded = enforceDirectorGuardrails(merged, localEvals, {
    fullScript,
    lang,
    density: safeDensity,
    tone: safeTone,
    illustrativeMix: safeMix,
    themePolicy: safeThemePolicy,
    autoMascot,
  });

  return { scenes: guarded, model: usedModel, chunkCount: chunks.length, retryCount };
}

// ============================================================================
// CAPCUT EDIT GUIDE EXPORTERS (.md & .srt)
// ============================================================================

function formatMmSs(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

function formatSrtTime(sec) {
  const totalMs = Math.max(0, Math.round((Number(sec) || 0) * 1000));
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildEditGuideMarkdown(project, lang = 'en') {
  const isTr = (lang || project?.uiLang) === 'tr';
  const scenes = Array.isArray(project?.scenes) ? project.scenes : [];
  const title = project?.title || project?.id || 'Base Track';
  const dur = Number(project?.durationSec || 0).toFixed(2);
  const gfxCount = scenes.filter((s) => s.template && s.template !== 'broll_placeholder').length;
  const brollScenes = scenes.filter((s) => !s.template || s.template === 'broll_placeholder');

  const lines = isTr
    ? [
        `# CapCut Kurgu Rehberi — ${title}`,
        '',
        `- **Proje ID:** \`${project?.id || ''}\``,
        `- **Toplam Süre:** ${dur} sn`,
        `- **Sahne Dağılımı:** ${scenes.length} sahne (${gfxCount} İnfografik · ${brollScenes.length} CapCut B-Roll / Meme alanı)`,
        `- **AI Yönetmen:** ${project?.directorMeta?.engineLabel || 'AI Yönetmen'}`,
        '',
        '## 1. CapCut Üst Katman B-Roll & Meme Listesi',
        '',
        '| Zaman | Süre | Sahne Sözleri | CapCut B-Roll / Meme Önerisi |',
        '| --- | --- | --- | --- |',
      ]
    : [
        `# CapCut Edit Guide — ${title}`,
        '',
        `- **Project ID:** \`${project?.id || ''}\``,
        `- **Total Duration:** ${dur}s`,
        `- **Scene Breakdown:** ${scenes.length} scenes (${gfxCount} Infographics · ${brollScenes.length} CapCut B-Roll / Meme slots)`,
        `- **AI Director:** ${project?.directorMeta?.engineLabel || 'AI Director'}`,
        '',
        '## 1. CapCut Overlay B-Roll & Meme Checklist',
        '',
        '| Time | Duration | Spoken Line | CapCut B-Roll / Meme Suggestion |',
        '| --- | --- | --- | --- |',
      ];

  for (const sc of brollScenes) {
    const range = `${formatMmSs(sc.startSec)} – ${formatMmSs(sc.endSec)}`;
    const d = `${Number(sc.durationSec || 0).toFixed(1)}s`;
    const quote = normalizeEditorialText(sc.scriptExcerpt || '').replace(/\|/g, '/');
    const hint = String(sc.brollHint || generateBrollHint(sc.scriptExcerpt, { lang: isTr ? 'tr' : 'en' })).replace(/\|/g, '/').trim();
    lines.push(`| \`${range}\` | ${d} | ${quote || '—'} | ${hint} |`);
  }

  lines.push('', isTr ? '## 2. Tam Zaman Çizelgesi (Tüm Sahneler)' : '## 2. Full Timeline Breakdown (All Scenes)', '');
  lines.push(isTr ? '| # | Zaman | Şablon | Tema / Kamera | Sözler / Not |' : '| # | Time | Template | Theme / Camera | Script / Note |');
  lines.push('| --- | --- | --- | --- | --- |');
  scenes.forEach((sc, idx) => {
    const range = `${formatMmSs(sc.startSec)} – ${formatMmSs(sc.endSec)}`;
    const isBroll = !sc.template || sc.template === 'broll_placeholder';
    const meta = isBroll ? 'CapCut B-Roll' : `${sc.props?.theme || 'dark_slate'} · ${sc.props?.cameraMove || 'zoom_in'}`;
    const note = isBroll
      ? `B-Roll: ${sc.brollHint || generateBrollHint(sc.scriptExcerpt, { lang: isTr ? 'tr' : 'en' })}`
      : normalizeEditorialText(sc.scriptExcerpt || sc.aiReason || '');
    lines.push(`| ${idx + 1} | \`${range}\` | \`${sc.template || 'broll_placeholder'}\` | ${meta} | ${String(note).replace(/\|/g, '/')} |`);
  });

  // V5.2 Creative Co-Director enrichment (when creativeSuggestions exist on the project)
  const cs = project?.creativeSuggestions;
  if (cs && typeof cs === 'object') {
    const cleanCell = (v) => String(v || '').replace(/\r?\n/g, ' ').replace(/\|/g, '/').trim();

    if (Array.isArray(cs.mascotBeats) && cs.mascotBeats.length > 0) {
      lines.push('', isTr ? '## 3. 🎭 Maskot Anları (Yaratıcı Eş-Yönetmen)' : '## 3. 🎭 Mascot Reaction Beats (Creative Co-Director)', '');
      lines.push(
        isTr
          ? '| Sahne | Zaman | Maskot & Konum | Kenar Notu | Gerekçe |'
          : '| Scene | Time | Mascot & Position | Margin Note | Why It Lands |'
      );
      lines.push('| --- | --- | --- | --- | --- |');
      for (const b of cs.mascotBeats) {
        lines.push(
          `| #${Number(b.sceneIndex) + 1} | \`${cleanCell(b.timecode)}\` | \`${cleanCell(b.mascotId)}\` (${cleanCell(b.position)}) | ${cleanCell(b.marginNote) || '—'} | ${cleanCell(b.reason) || '—'} |`
        );
      }
    }

    if (Array.isArray(cs.customVisualIdeas) && cs.customVisualIdeas.length > 0) {
      lines.push('', isTr ? '## 4. 🎨 Bölüme Özel Grafik Fikirleri' : '## 4. 🎨 Custom Episode Visual Ideas', '');
      lines.push(
        isTr
          ? '| Sahne | Zaman | Konsept | Neden Daha İyi? | Görsel Tarif | Üretim Promptu |'
          : '| Scene | Time | Concept | Why Better? | Visual Spec | Image Prompt |'
      );
      lines.push('| --- | --- | --- | --- | --- | --- |');
      for (const v of cs.customVisualIdeas) {
        lines.push(
          `| #${Number(v.sceneIndex) + 1} | \`${cleanCell(v.timecode)}\` | **${cleanCell(v.conceptTitle)}** | ${cleanCell(v.whyBetter)} | ${cleanCell(v.visualSpec)} | \`${cleanCell(v.imagePrompt)}\` |`
        );
      }
    }

    if (Array.isArray(cs.capcutBeatSheet) && cs.capcutBeatSheet.length > 0) {
      lines.push('', isTr ? '## 5. 🎬 CapCut B-Roll / SFX Rehberi' : '## 5. 🎬 CapCut B-Roll & SFX Beat Sheet', '');
      lines.push(
        isTr
          ? '| Sahne | Zaman | Süre | Tür | Kurgu Önerisi | Stok / SFX Arama |'
          : '| Scene | Time | Duration | Type | Edit Suggestion | Stock / SFX Query |'
      );
      lines.push('| --- | --- | --- | --- | --- | --- |');
      for (const c of cs.capcutBeatSheet) {
        lines.push(
          `| #${Number(c.sceneIndex) + 1} | \`${cleanCell(c.timecode)}\` | ${cleanCell(c.durationSec)} | \`${cleanCell(c.type)}\` | ${cleanCell(c.suggestion)} | \`${cleanCell(c.searchQuery)}\` |`
        );
      }
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function buildEditGuideSrt(project, lang = 'en') {
  const safeLang = (lang || project?.uiLang) === 'tr' ? 'tr' : 'en';
  const scenes = Array.isArray(project?.scenes) ? project.scenes : [];
  const blocks = [];
  scenes.forEach((sc, idx) => {
    const start = formatSrtTime(sc.startSec);
    const end = formatSrtTime(Math.max(Number(sc.startSec || 0) + 0.2, Number(sc.endSec || 0)));
    const isBroll = !sc.template || sc.template === 'broll_placeholder';
    const line1 = isBroll
      ? `[B-ROLL] ${sc.brollHint || generateBrollHint(sc.scriptExcerpt, { lang: safeLang })}`
      : `[GFX: ${sc.template}] (${sc.props?.theme || 'dark_slate'})`;
    const line2 = normalizeEditorialText(sc.scriptExcerpt || '');
    blocks.push(`${idx + 1}\n${start} --> ${end}\n${line1}${line2 ? `\n${line2}` : ''}`);
  });
  return `${blocks.join('\n\n')}\n`;
}

/**
 * Main Auto-Director V2.5 entrypoint (Chunked Gemini Flash + Strict sceneIndex Lock + Clean Non-Chopper Fallback).
 */
export async function planBaseTrackWithDirector({
  scenes = [],
  availableLogos = ['bmw', 'ford', 'toyota'],
  lang = 'en',
  density = 'full',
  tone = 'auto',
  illustrativeMix = '',
  themePolicy = 'act_blocks',
  autoMascot = false,
  forceLocal = false,
  memoryPath = null,
  onLog = () => {},
  _mockChunkCaller = null,
} = {}) {
  const safeLang = lang === 'tr' ? 'tr' : 'en';
  const isTr = safeLang === 'tr';
  const safeLogos = normalizeAvailableLogos(availableLogos);
  const safeDensity = normalizeDensity(density);
  const requestedTone = normalizeTone(tone);
  const fullScript = Array.isArray(scenes) ? scenes.map((s) => s.scriptExcerpt || '').join(' ') : '';
  const resolvedTone = requestedTone === 'auto' ? detectScriptTone(fullScript) : requestedTone;
  const resolvedMix = normalizeIllustrativeMix(illustrativeMix, resolvedTone);
  const resolvedThemePolicy = normalizeThemePolicy(themePolicy);
  const enableMascot = autoMascot === true;

  if (!Array.isArray(scenes) || scenes.length === 0) {
    return {
      scenes: [],
      directorMeta: {
        engine: 'local',
        engineLabel: isTr ? 'Yerel Akıllı Motor (TR/EN)' : 'Local Smart Engine (EN/TR)',
        graphicCount: 0,
        sceneCount: 0,
        graphicRatioPct: 0,
        density: safeDensity,
        tone: requestedTone,
        resolvedTone,
        illustrativeMix: resolvedMix,
        themePolicy: resolvedThemePolicy,
        autoMascot: enableMascot,
        cooldown: TEMPLATE_COOLDOWN,
        chunkCount: 0,
        lang: safeLang,
        plannedAt: new Date().toISOString(),
      },
    };
  }

  const apiKey = forceLocal ? '' : _mockChunkCaller ? 'mock-key' : String(process.env.GEMINI_API_KEY || '').trim();
  const groqKey = forceLocal ? '' : String(process.env.GROQ_API_KEY || '').trim();
  let plannedScenes = null;
  let engine = 'local';
  let engineLabel = isTr ? 'Yerel Akıllı Motor (TR/EN)' : 'Local Smart Engine (EN/TR)';
  let fallbackReason = null;
  let chunkCount = 1;
  let retryCount = 0;

  if (apiKey || groqKey) {
    try {
      onLog(
        isTr
          ? `[AI Yönetmen Pro V4.5] Bağlamlı LLM planlama (${scenes.length} sahne, yoğunluk: ${safeDensity}, ton: ${resolvedTone}, illüstrasyon: ${resolvedMix}, tema: ${resolvedThemePolicy})...`
          : `[AI Director Pro V4.5] Contextual LLM planning (${scenes.length} scenes, density: ${safeDensity}, tone: ${resolvedTone}, illustrative: ${resolvedMix}, theme: ${resolvedThemePolicy})...`
      );
      const res = await runGeminiAutoDirector(scenes, safeLogos, apiKey, {
        lang: safeLang,
        density: safeDensity,
        tone: resolvedTone,
        illustrativeMix: resolvedMix,
        themePolicy: resolvedThemePolicy,
        autoMascot: enableMascot,
        memoryPath,
        onLog,
        _mockChunkCaller,
      });
      plannedScenes = res.scenes;
      chunkCount = res.chunkCount || 1;
      retryCount = res.retryCount || 0;
      engine = String(res.model || '').startsWith('groq/') ? 'groq' : 'gemini';
      engineLabel = `AI Director Pro (${res.model}${chunkCount > 1 ? ` · ${chunkCount} chunks` : ''})`;
      onLog(
        isTr
          ? `[AI Yönetmen Pro V4.5] ${engineLabel} planı başarıyla üretti.`
          : `[AI Director Pro V4.5] Plan generated successfully via ${engineLabel}.`
      );
    } catch (err) {
      fallbackReason = err.message;
      onLog(
        isTr
          ? `[AI Yönetmen Pro V4.5] LLM erişilemedi (${err.message}) → Temiz Yerel Motor devreye alındı.`
          : `[AI Director Pro V4.5] LLM unavailable (${err.message}) → Falling back to clean Local Engine.`
      );
    }
  }

  if (!plannedScenes) {
    plannedScenes = runLocalAutoDirector(scenes, safeLogos, {
      lang: safeLang,
      density: safeDensity,
      tone: resolvedTone,
      illustrativeMix: resolvedMix,
      themePolicy: resolvedThemePolicy,
      autoMascot: enableMascot,
    });
    engine = 'local';
    engineLabel = isTr
      ? fallbackReason
        ? 'Yerel Akıllı Motor (TR/EN Fallback)'
        : 'Yerel Akıllı Motor (TR/EN)'
      : fallbackReason
        ? 'Local Smart Engine (EN/TR Fallback)'
        : 'Local Smart Engine (EN/TR)';
  }

  // V4.4 Stage-2 Quality Auditor & AI Self-Repair Pass (runs on BOTH LLM and Local plans!)
  const fullScriptText = scenes.map((s) => s.scriptExcerpt || '').join(' ');
  const auditRes = await auditAndRepairDirectorPlan(plannedScenes, {
    lang: safeLang,
    tone: resolvedTone,
    density: safeDensity,
    fullScript: fullScriptText,
    geminiApiKey: forceLocal ? '' : apiKey,
    groqApiKey: forceLocal ? '' : groqKey,
    memoryPath,
    onLog,
  });
  plannedScenes = auditRes.scenes;

  const graphicCount = plannedScenes.filter((s) => s.template !== 'broll_placeholder').length;
  const customSceneCount = plannedScenes.filter((s) => s.template === 'custom_scene').length;
  const graphicRatioPct = Math.round((graphicCount / plannedScenes.length) * 100);

  return {
    scenes: plannedScenes,
    directorMeta: {
      engine,
      engineLabel,
      graphicCount,
      customSceneCount,
      sceneCount: plannedScenes.length,
      graphicRatioPct,
      density: safeDensity,
      tone: requestedTone,
      resolvedTone,
      illustrativeMix: resolvedMix,
      themePolicy: resolvedThemePolicy,
      autoMascot: enableMascot,
      cooldown: CUSTOM_SCENE_COOLDOWN,
      chunkCount,
      retryCount,
      selfRepairCount: auditRes.repairCount,
      llmRepairedCount: auditRes.llmRepairedCount,
      lang: safeLang,
      fallbackReason,
      plannedAt: new Date().toISOString(),
    },
  };
}

/**
 * V5.1 Targeted Single-Scene Replan:
 * Replans ONLY `scenes[sceneIndex]` using the user's immediate correction note + learned director memory +
 * neighbor scene context, validated strictly by `validateSceneSemantics`, without altering any other scene!
 */
export async function replanSingleSceneWithDirector({
  scenes = [],
  sceneIndex = 0,
  availableLogos = ['bmw', 'ford', 'toyota'],
  lang = 'tr',
  density = 'full',
  tone = 'documentary',
  illustrativeMix = 'balanced',
  themePolicy = 'act_blocks',
  autoMascot = false,
  userInstruction = '',
  reasonCode = 'custom',
  memoryPath = null,
  forceLocal = false,
  onLog = () => {},
  _mockSingleCaller = null,
} = {}) {
  const safeLang = lang === 'tr' ? 'tr' : 'en';
  const isTr = safeLang === 'tr';
  const safeLogos = normalizeAvailableLogos(availableLogos);
  const idx = Number(sceneIndex);
  if (!Array.isArray(scenes) || !Number.isInteger(idx) || idx < 0 || idx >= scenes.length) {
    throw new Error(`Invalid sceneIndex for single-scene replan: ${sceneIndex}`);
  }

  const target = scenes[idx];
  const targetText = normalizeEditorialText(target.scriptExcerpt || '');
  const prevScene = idx > 0 ? scenes[idx - 1] : null;
  const nextScene = idx + 1 < scenes.length ? scenes[idx + 1] : null;
  const prevTemplateKey =
    target.template === 'custom_scene' ? `custom_scene:${target.props?.sceneId || ''}` : String(target.template || '');
  const preservedTheme = target.props?.theme || (prevScene?.props?.theme) || 'dark_slate';
  const preservedCamera = target.props?.cameraMove || 'zoom_in';
  const safeTone = tone === 'story' || tone === 'investigative' ? tone : 'documentary';
  const fullScript = scenes.map((s) => s.scriptExcerpt || '').join(' ');

  const liveCatalog = getDirectorTemplateCatalog({ tone: safeTone });
  const customEntries = liveCatalog.filter((e) => e.template === 'custom_scene');
  const packHighlights = customEntries
    .filter((e) => e.pack === 'pack_e' || e.pack === 'pack_d')
    .map((e) => `- "${e.id}": ${e.useWhen} | requiredProps: { sceneId: "${e.id}", ${(e.requiredProps || []).join(', ')} }`)
    .join('\n');

  const memoryBlock = buildMemoryPromptBlock({
    sceneTexts: [targetText, userInstruction],
    lang: safeLang,
    maxRules: 12,
    maxCorrections: 6,
    maxGoodExamples: 4,
    memoryPath,
  });

  const apiKey = forceLocal ? '' : _mockSingleCaller ? 'mock-key' : String(process.env.GEMINI_API_KEY || '').trim();
  const groqKey = forceLocal ? '' : String(process.env.GROQ_API_KEY || '').trim();
  const caller =
    _mockSingleCaller ||
    (apiKey || groqKey ? (prompt) => callLlmWithFallback(prompt, { geminiApiKey: apiKey, groqApiKey: groqKey }) : null);

  let chosen = null;
  let engine = 'local';

  if (caller) {
    const prompt = `You are a V5.1 broadcast documentary art director replanning ONLY ONE scene (sceneIndex=${idx}).
Do NOT repeat the rejected template "${prevTemplateKey}" unless the user explicitly requested keeping it and only fixing its text.
Target Scene:
${JSON.stringify({
  sceneIndex: idx,
  id: target.id || `scene_${String(idx + 1).padStart(2, '0')}`,
  startSec: target.startSec,
  endSec: target.endSec,
  text: targetText,
  rejectedTemplate: prevTemplateKey,
  rejectedProps: target.props || {},
}, null, 2)}

Immediate User Correction Request:
- reasonCode: "${reasonCode || 'custom'}"
- instruction: "${String(userInstruction || '').trim() || 'Choose a much cleaner, topic-accurate, conceptual graphic for this exact sentence.'}"

Neighbor Context (FOR CONTINUITY ONLY — NEVER borrow or spoil neighbor text into target props!):
- previousScene: ${prevScene ? JSON.stringify({ template: prevScene.template, sceneId: prevScene.props?.sceneId || '', text: String(prevScene.scriptExcerpt || '').slice(0, 100) }) : 'null'}
- nextScene: ${nextScene ? JSON.stringify({ template: nextScene.template, sceneId: nextScene.props?.sceneId || '', text: String(nextScene.scriptExcerpt || '').slice(0, 100) }) : 'null'}

AVAILABLE PACK E & PACK D VISUALS (via template="custom_scene"):
${packHighlights}
CORE TEMPLATES: kinetic_beat, quote_card, rolling_counter, bar_chart, stat_grid, versus_split, checklist_card, process_flow, callout_zoom, headline_card, timeline_strip, evidence_board, claim_autopsy, document_forensics, before_after_wipe, custom_scene.
ALLOWED 61 LUCIDE ICONS: ${JSON.stringify(ICON_NAMES)}
AVAILABLE LOGOS: ${JSON.stringify(safeLogos)}

STRICT V5.1 SEMANTIC RULES:
- Extract ALL titles, bullets, numbers and concepts EXCLUSIVELY from Target Scene's "text".
- NO_WORD_SALAD (no single-word chopping or single-word title echoes), NO_DUPLICATE_SIDES, NO_FABRICATED_METRICS, NO_EMPTY_SLOTS, NO_TRUNCATED_CLAUSE, NO_TOPIC_LEAK, NO_FORWARD_SPOILER.
- Output language MUST be strictly ${isTr ? 'Turkish (Türkçe — ZERO English labels like DATA BREAKDOWN / BEFORE / AFTER / KEY TAKEAWAY)' : 'English'}.
${memoryBlock ? `\n${memoryBlock}\n` : ''}
Reply strictly in valid JSON with a single-element scenes array:
{ "scenes": [{ "sceneIndex": ${idx}, "id": "${target.id || `scene_${String(idx + 1).padStart(2, '0')}`}", "template": "...", "props": {}, "aiReason": "..." }] }`;

    try {
      onLog(
        isTr
          ? `[AI Yönetmen V5.1] Sahne #${idx + 1} yeni kural ve hafıza ile yeniden planlanıyor...`
          : `[AI Director V5.1] Replanning scene #${idx + 1} with new rule & memory...`
      );
      const res = await caller(prompt, { isSingleReplan: true, sceneIndex: idx });
      const list = Array.isArray(res?.scenes) ? res.scenes : [];
      const cand = list.find((item) => Number(item?.sceneIndex) === idx) || list[0];
      if (cand && ALLOWED_TEMPLATES.has(cand.template)) {
        const nextProps = cand.props && typeof cand.props === 'object' ? { ...cand.props } : {};
        nextProps.theme = nextProps.theme || preservedTheme;
        nextProps.lang = safeLang;
        nextProps.tone = safeTone;
        nextProps.cameraMove = nextProps.cameraMove || preservedCamera;
        const candScene = { ...target, template: cand.template, props: nextProps };
        const sem = validateSceneSemantics(candScene, targetText, scenes, idx, { lang: safeLang, fullScript });
        const customValid =
          cand.template !== 'custom_scene' ||
          (ALLOWED_CUSTOM_SCENE_IDS.has(String(nextProps.sceneId || '').trim()) &&
            isCustomScenePropsComplete(String(nextProps.sceneId || '').trim(), nextProps));
        if (sem.ok && customValid) {
          chosen = {
            ...target,
            template: cand.template,
            props: nextProps,
            aiReason: String(
              cand.aiReason || (isTr ? 'Öğrenilen kural ile tekil yeniden planlandı' : 'Replanned with learned rule')
            ),
          };
          engine = String(res?.model || '').startsWith('groq/') ? 'groq' : 'gemini';
        }
      }
    } catch (err) {
      onLog(
        isTr
          ? `[AI Yönetmen V5.1] Tekil LLM yeniden planlama hatası (${err.message}) → Temiz yerel alternatif seçiliyor.`
          : `[AI Director V5.1] Single-scene LLM replan error (${err.message}) → Choosing clean local alternative.`
      );
    }
  }

  // Deterministic clean local alternative if LLM unavailable or candidate rejected
  if (!chosen) {
    const ev = evaluateSceneLocally(target, safeLogos, {
      prevExcerpt: prevScene?.scriptExcerpt || '',
      lang: safeLang,
      tone: safeTone,
      illustrativeMix,
    });
    const candidates = Array.isArray(ev?.candidates) ? ev.candidates : [];
    for (const c of candidates) {
      const cKey = c.template === 'custom_scene' ? `custom_scene:${c.props?.sceneId || ''}` : c.template;
      if (cKey === prevTemplateKey) continue;
      if (c.template === 'broll_placeholder' && density === 'full') continue;
      const mergedProps = {
        ...(c.props || {}),
        theme: preservedTheme,
        lang: safeLang,
        tone: safeTone,
        cameraMove: preservedCamera,
      };
      const testScene = { ...target, template: c.template, props: mergedProps };
      const sem = validateSceneSemantics(testScene, targetText, scenes, idx, { lang: safeLang, fullScript });
      const customValid =
        c.template !== 'custom_scene' ||
        (ALLOWED_CUSTOM_SCENE_IDS.has(String(mergedProps.sceneId || '').trim()) &&
          isCustomScenePropsComplete(String(mergedProps.sceneId || '').trim(), mergedProps));
      if (sem.ok && customValid) {
        chosen = {
          ...target,
          template: c.template,
          props: mergedProps,
          aiReason: isTr
            ? `Tekil yeniden planlama (${c.template === 'custom_scene' ? mergedProps.sceneId : c.template})`
            : `Single-scene replan (${c.template === 'custom_scene' ? mergedProps.sceneId : c.template})`,
        };
        break;
      }
    }
    if (!chosen) {
      const fallbackTpl = prevTemplateKey === 'kinetic_beat' ? 'quote_card' : 'kinetic_beat';
      const fallbackProps =
        fallbackTpl === 'quote_card'
          ? {
              quote: targetText,
              author: '',
              kicker: '',
              highlightWord: pickTurkishHighlightPhrase(targetText, safeLang),
              theme: preservedTheme,
              lang: safeLang,
              tone: safeTone,
              cameraMove: preservedCamera,
            }
          : {
              ...buildGroundedKineticBeat(targetText),
              theme: preservedTheme,
              lang: safeLang,
              tone: safeTone,
              cameraMove: preservedCamera,
            };
      chosen = {
        ...target,
        template: fallbackTpl,
        props: fallbackProps,
        aiReason: isTr
          ? `Temiz tekil yeniden planlama (${fallbackTpl})`
          : `Clean single-scene replan (${fallbackTpl})`,
      };
    }
    engine = 'local';
  }

  return {
    scene: chosen,
    engine,
    sceneIndex: idx,
  };
}
