export const meta = {
  name: 'nutrient-l10n',
  description: 'Source ja-JP + zh-CN names for the 149 SR nutrients, INFOODS-anchored, with an adversarial verify pass',
  phases: [
    { title: 'Source', detail: 'one agent per nutrient family — JA/ZH names + INFOODS tagname, web-verified' },
    { title: 'Verify', detail: 'adversarial check of each family against MEXT / GB 28050 / INFOODS' },
  ],
};

// [id, USDA name, unit] for every distinct SR Legacy nutrient (the build's
// 149-id target — the tripwire fails on any gap).
const DICT = [
  [1003, 'Protein', 'G'], [1004, 'Total lipid (fat)', 'G'], [1005, 'Carbohydrate, by difference', 'G'],
  [1007, 'Ash', 'G'], [1008, 'Energy', 'KCAL'], [1009, 'Starch', 'G'], [1010, 'Sucrose', 'G'],
  [1011, 'Glucose', 'G'], [1012, 'Fructose', 'G'], [1013, 'Lactose', 'G'], [1014, 'Maltose', 'G'],
  [1018, 'Alcohol, ethyl', 'G'], [1051, 'Water', 'G'], [1057, 'Caffeine', 'MG'], [1058, 'Theobromine', 'MG'],
  [1062, 'Energy', 'kJ'], [1075, 'Galactose', 'G'], [1079, 'Fiber, total dietary', 'G'],
  [1087, 'Calcium, Ca', 'MG'], [1089, 'Iron, Fe', 'MG'], [1090, 'Magnesium, Mg', 'MG'],
  [1091, 'Phosphorus, P', 'MG'], [1092, 'Potassium, K', 'MG'], [1093, 'Sodium, Na', 'MG'],
  [1095, 'Zinc, Zn', 'MG'], [1098, 'Copper, Cu', 'MG'], [1099, 'Fluoride, F', 'UG'],
  [1101, 'Manganese, Mn', 'MG'], [1103, 'Selenium, Se', 'UG'], [1104, 'Vitamin A, IU', 'IU'],
  [1105, 'Retinol', 'UG'], [1106, 'Vitamin A, RAE', 'UG'], [1107, 'Carotene, beta', 'UG'],
  [1108, 'Carotene, alpha', 'UG'], [1109, 'Vitamin E (alpha-tocopherol)', 'MG'],
  [1110, 'Vitamin D (D2 + D3), International Units', 'IU'], [1111, 'Vitamin D2 (ergocalciferol)', 'UG'],
  [1112, 'Vitamin D3 (cholecalciferol)', 'UG'], [1114, 'Vitamin D (D2 + D3)', 'UG'],
  [1120, 'Cryptoxanthin, beta', 'UG'], [1122, 'Lycopene', 'UG'], [1123, 'Lutein + zeaxanthin', 'UG'],
  [1125, 'Tocopherol, beta', 'MG'], [1126, 'Tocopherol, gamma', 'MG'], [1127, 'Tocopherol, delta', 'MG'],
  [1128, 'Tocotrienol, alpha', 'MG'], [1129, 'Tocotrienol, beta', 'MG'], [1130, 'Tocotrienol, gamma', 'MG'],
  [1131, 'Tocotrienol, delta', 'MG'], [1162, 'Vitamin C, total ascorbic acid', 'MG'], [1165, 'Thiamin', 'MG'],
  [1166, 'Riboflavin', 'MG'], [1167, 'Niacin', 'MG'], [1170, 'Pantothenic acid', 'MG'],
  [1175, 'Vitamin B-6', 'MG'], [1177, 'Folate, total', 'UG'], [1178, 'Vitamin B-12', 'UG'],
  [1180, 'Choline, total', 'MG'], [1183, 'Vitamin K (Menaquinone-4)', 'UG'],
  [1184, 'Vitamin K (Dihydrophylloquinone)', 'UG'], [1185, 'Vitamin K (phylloquinone)', 'UG'],
  [1186, 'Folic acid', 'UG'], [1187, 'Folate, food', 'UG'], [1190, 'Folate, DFE', 'UG'],
  [1198, 'Betaine', 'MG'], [1210, 'Tryptophan', 'G'], [1211, 'Threonine', 'G'], [1212, 'Isoleucine', 'G'],
  [1213, 'Leucine', 'G'], [1214, 'Lysine', 'G'], [1215, 'Methionine', 'G'], [1216, 'Cystine', 'G'],
  [1217, 'Phenylalanine', 'G'], [1218, 'Tyrosine', 'G'], [1219, 'Valine', 'G'], [1220, 'Arginine', 'G'],
  [1221, 'Histidine', 'G'], [1222, 'Alanine', 'G'], [1223, 'Aspartic acid', 'G'], [1224, 'Glutamic acid', 'G'],
  [1225, 'Glycine', 'G'], [1226, 'Proline', 'G'], [1227, 'Serine', 'G'], [1228, 'Hydroxyproline', 'G'],
  [1242, 'Vitamin E, added', 'MG'], [1246, 'Vitamin B-12, added', 'UG'], [1253, 'Cholesterol', 'MG'],
  [1257, 'Fatty acids, total trans', 'G'], [1258, 'Fatty acids, total saturated', 'G'], [1259, 'SFA 4:0', 'G'],
  [1260, 'SFA 6:0', 'G'], [1261, 'SFA 8:0', 'G'], [1262, 'SFA 10:0', 'G'], [1263, 'SFA 12:0', 'G'],
  [1264, 'SFA 14:0', 'G'], [1265, 'SFA 16:0', 'G'], [1266, 'SFA 18:0', 'G'], [1267, 'SFA 20:0', 'G'],
  [1268, 'MUFA 18:1', 'G'], [1269, 'PUFA 18:2', 'G'], [1270, 'PUFA 18:3', 'G'], [1271, 'PUFA 20:4', 'G'],
  [1272, 'PUFA 22:6 n-3 (DHA)', 'G'], [1273, 'SFA 22:0', 'G'], [1274, 'MUFA 14:1', 'G'], [1275, 'MUFA 16:1', 'G'],
  [1276, 'PUFA 18:4', 'G'], [1277, 'MUFA 20:1', 'G'], [1278, 'PUFA 20:5 n-3 (EPA)', 'G'], [1279, 'MUFA 22:1', 'G'],
  [1280, 'PUFA 22:5 n-3 (DPA)', 'G'], [1283, 'Phytosterols', 'MG'], [1285, 'Stigmasterol', 'MG'],
  [1286, 'Campesterol', 'MG'], [1288, 'Beta-sitosterol', 'MG'], [1292, 'Fatty acids, total monounsaturated', 'G'],
  [1293, 'Fatty acids, total polyunsaturated', 'G'], [1299, 'SFA 15:0', 'G'], [1300, 'SFA 17:0', 'G'],
  [1301, 'SFA 24:0', 'G'], [1303, 'TFA 16:1 t', 'G'], [1304, 'TFA 18:1 t', 'G'], [1305, 'TFA 22:1 t', 'G'],
  [1306, 'TFA 18:2 t not further defined', 'G'], [1307, 'PUFA 18:2 i', 'G'], [1310, 'TFA 18:2 t,t', 'G'],
  [1311, 'PUFA 18:2 CLAs', 'G'], [1312, 'MUFA 24:1 c', 'G'], [1313, 'PUFA 20:2 n-6 c,c', 'G'],
  [1314, 'MUFA 16:1 c', 'G'], [1315, 'MUFA 18:1 c', 'G'], [1316, 'PUFA 18:2 n-6 c,c', 'G'],
  [1317, 'MUFA 22:1 c', 'G'], [1321, 'PUFA 18:3 n-6 c,c,c', 'G'], [1323, 'MUFA 17:1', 'G'],
  [1325, 'PUFA 20:3', 'G'], [1329, 'Fatty acids, total trans-monoenoic', 'G'],
  [1331, 'Fatty acids, total trans-polyenoic', 'G'], [1332, 'SFA 13:0', 'G'], [1333, 'MUFA 15:1', 'G'],
  [1404, 'PUFA 18:3 n-3 c,c,c (ALA)', 'G'], [1405, 'PUFA 20:3 n-3', 'G'], [1406, 'PUFA 20:4 n-6', 'G'],
  [1408, 'PUFA 2:4 n-6', 'G'], [1409, 'PUFA 18:3i', 'G'], [1410, 'PUFA 21:5', 'G'], [1411, 'PUFA 22:4', 'G'],
  [1412, 'MUFA 18:1-11 t (18:1t n-7)', 'G'], [2000, 'Sugars, Total', 'G'],
];

const AMINO = new Set([1210, 1211, 1212, 1213, 1214, 1215, 1216, 1217, 1218, 1219, 1220, 1221, 1222, 1223, 1224, 1225, 1226, 1227, 1228]);
const MINERAL = new Set([1087, 1089, 1090, 1091, 1092, 1093, 1095, 1098, 1099, 1101, 1103]);
const SUGAR = new Set([1010, 1011, 1012, 1013, 1014, 1075]);

function familyOf([id, name]) {
  if (/^(SFA|MUFA|PUFA|TFA) /.test(name) || /^Fatty acids/.test(name)) return 'fatty_acids';
  if (AMINO.has(id)) return 'amino_acids';
  if (/sterol|Stigmasterol|Campesterol|Phytosterols/i.test(name)) return 'sterols';
  if (MINERAL.has(id)) return 'minerals';
  if (/^(Vitamin|Tocopherol|Tocotrienol|Carotene|Retinol|Cryptoxanthin|Thiamin|Riboflavin|Niacin|Pantothenic|Folate|Folic|Choline|Betaine)/.test(name)) return 'vitamins';
  if (SUGAR.has(id)) return 'sugars';
  return 'proximates';
}

// Partition into families; split the big fatty-acid family so no agent carries ~55.
const byFamily = new Map();
for (const row of DICT) {
  const f = familyOf(row);
  if (!byFamily.has(f)) byFamily.set(f, []);
  byFamily.get(f).push({ id: row[0], name: row[1], unit: row[2] });
}
const groups = [];
for (const [family, items] of byFamily) {
  if (family === 'fatty_acids') {
    const mid = Math.ceil(items.length / 2);
    groups.push({ family: 'fatty_acids_a', items: items.slice(0, mid) });
    groups.push({ family: 'fatty_acids_b', items: items.slice(mid) });
  } else {
    groups.push({ family, items });
  }
}
log(`${DICT.length} nutrients in ${groups.length} family groups: ${groups.map((g) => `${g.family}(${g.items.length})`).join(', ')}`);

const ENTRY_SCHEMA = {
  type: 'object',
  required: ['entries'],
  additionalProperties: false,
  properties: {
    entries: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'tagname', 'ja', 'zh', 'ja_basis', 'zh_basis'],
        additionalProperties: false,
        properties: {
          id: { type: 'integer' },
          tagname: { type: 'string', description: 'FAO/INFOODS component tagname, e.g. PROCNT, FASAT, F18D2, TRP_G, CA, ENERC_KCAL' },
          ja: { type: 'string', description: 'Japanese display name (MEXT 成分表2020 term)' },
          zh: { type: 'string', description: 'Simplified Chinese display name (GB 28050 / 中国食物成分表 term)' },
          ja_basis: { type: 'string', description: 'short citation for the JA name' },
          zh_basis: { type: 'string', description: 'short citation for the ZH name' },
        },
      },
    },
  },
};

const SOURCE = (g) => `You localize USDA nutrient names into Japanese (ja-JP) and Simplified Chinese (zh-CN, mainland) for a nutrition database. Family: ${g.family}.

For EACH nutrient below give:
- ja: the standard display term from Japan's 日本食品標準成分表2020年版（八訂）(MEXT) — the concise label, e.g. たんぱく質 / 飽和脂肪酸 / トリプトファン, NOT a description.
- zh: the standard term from China's GB 28050-2011 nutrition labelling and 中国食物成分表, e.g. 蛋白质 / 饱和脂肪酸 / 色氨酸.
- tagname: the FAO/INFOODS component identifier. Examples: Protein=PROCNT, Total fat=FAT, Saturated=FASAT, Trans=FATRN, Mono=FAMS, Poly=FAPU, Cholesterol=CHOLE, Fiber=FIBTG, Carbohydrate by difference=CHOCDF, Sugars total=SUGAR, Energy kcal=ENERC_KCAL, Energy kJ=ENERC_KJ, Water=WATER, Ash=ASH, Calcium=CA, Iron=FE, Sodium=NA; individual fatty acids use Fc_d form (4:0=F4D0, 18:2=F18D2, 22:6 n-3=F22D6N3); amino acids add _G (Tryptophan=TRP_G, Lysine=LYS_G). If no exact INFOODS tagname exists, give the closest standard one and note it in the basis.
- ja_basis / zh_basis: a short citation (standard + table/item).

Use web search to CONFIRM the INFOODS tagname and each national-standard term — do not guess from memory. Keep fatty-acid carbon notation (16:0) intact inside names. Return an entry for every id; ids are stable, echo them exactly.

Nutrients:
${g.items.map((n) => `  ${n.id}  ${n.name}  [${n.unit}]`).join('\n')}`;

const VERIFY = (g, sourced) => `Adversarially verify these JA/ZH nutrient names and INFOODS tagnames for the ${g.family} family. For each entry, independently confirm against the authoritative sources (MEXT 日本食品標準成分表2020, China GB 28050-2011 / 中国食物成分表, FAO/INFOODS tagname list) that:
- the INFOODS tagname is the correct component identifier,
- ja is the exact standard Japanese term (not a transliteration or paraphrase),
- zh is the exact standard mainland-Chinese term.
Correct anything wrong, non-standard, or mistransliterated. Use web search where unsure. Return the FINAL corrected entry for EVERY id (same schema). Default to the more authoritative standard term when the source disagrees.

Entries to verify:
${JSON.stringify(sourced, null, 2)}`;

const results = await pipeline(
  groups,
  (g) => agent(SOURCE(g), { label: `source:${g.family}`, phase: 'Source', schema: ENTRY_SCHEMA }).then((r) => ({ g, r })),
  ({ g, r }) => agent(VERIFY(g, r?.entries ?? []), { label: `verify:${g.family}`, phase: 'Verify', schema: ENTRY_SCHEMA }),
);

const entries = results.filter(Boolean).flatMap((r) => r.entries ?? []);
const byId = new Map(entries.map((e) => [e.id, e]));
const missing = DICT.map((d) => d[0]).filter((id) => !byId.has(id));
log(`sourced ${byId.size}/${DICT.length} ids${missing.length ? `; MISSING ${missing.join(', ')}` : ' — complete'}`);

return { entries: [...byId.values()].sort((a, b) => a.id - b.id), missing };
