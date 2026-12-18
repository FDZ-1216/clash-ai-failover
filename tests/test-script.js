"use strict";

const assert = require("assert");
const { main, USER_CONFIG } = require("../clash-ai-failover.js");

function createMockConfig() {
  return {
    proxies: [
      { name: "剩余流量：120 GB", type: "ss" },
      { name: "套餐到期：2027-01-01", type: "ss" },
      { name: "🇭🇰香港 01 | IEPL", type: "ss" },
      { name: "🇨🇳回国专线 01", type: "ss" },
      { name: "🇷🇺俄罗斯 01", type: "ss" },
      { name: "🇺🇸美国 01 | 0.01倍下载", type: "ss" },
      { name: "🇺🇸美国 01 | 三网推荐", type: "ss" },
      { name: "🇺🇸圣何塞 02 | IEPL专线", type: "ss" },
      { name: "🇺🇸美国 03", type: "ss" },
      { name: "🇯🇵AWS日本 01 | 电信移动联通推荐", type: "ss" },
      { name: "🇯🇵日本 02 | 专线", type: "ss" },
      { name: "🇯🇵日本 03", type: "ss" },
      { name: "🇸🇬AWS新加坡 01", type: "ss" },
      { name: "🇸🇬狮城 02 | 原生", type: "ss" },
      { name: "🇸🇬新加坡 03", type: "ss" },
      { name: "🇹🇼台湾 01", type: "ss" },
      { name: "🇬🇧英国 01", type: "ss" },
      { name: "未知地区测试节点", type: "ss" }
    ],
    "proxy-groups": [
      { name: "🚀节点选择", type: "select", proxies: ["♻️自动选择", "🇯🇵日本节点"] },
      { name: "🤖AI网站", type: "select", proxies: ["🇺🇸美国节点", "🇯🇵日本节点"] },
      { name: "🇺🇸美国节点", type: "url-test", proxies: ["🇺🇸美国 01 | 三网推荐"] },
      { name: "🇯🇵日本节点", type: "url-test", proxies: ["🇯🇵AWS日本 01 | 电信移动联通推荐"] },
      { name: "🇸🇬狮城节点", type: "url-test", proxies: ["🇸🇬AWS新加坡 01"] }
    ],
    rules: [
      "GEOIP,CN,DIRECT",
      "MATCH,🚀节点选择"
    ]
  };
}

function findGroup(cfg, name) {
  return cfg["proxy-groups"].find((g) => g.name === name);
}

// Test 1: Full failover pool generation, filtering, priority, select wrapper, and rules
(function testFullCoverageAndPriority() {
  const cfg = main(createMockConfig(), "test-profile");

  const openai = findGroup(cfg, "OpenAI 自动备用");
  const trae = findGroup(cfg, "Trae 自动备用");
  const gemini = findGroup(cfg, "Gemini 自动备用");
  const antigravity = findGroup(cfg, "Antigravity 自动备用");
  const antigravitySelect = findGroup(cfg, "Antigravity 节点");

  assert.ok(openai, "OpenAI 自动备用 group should exist");
  assert.ok(trae, "Trae 自动备用 group should exist");
  assert.ok(gemini, "Gemini 自动备用 group should exist");
  assert.ok(antigravity, "Antigravity 自动备用 group should exist");
  assert.ok(antigravitySelect, "Antigravity 节点 select wrapper should exist");

  assert.strictEqual(openai.type, "fallback");
  assert.strictEqual(gemini.type, "fallback");
  assert.strictEqual(antigravity.type, "fallback");
  assert.strictEqual(trae.type, "fallback");
  assert.strictEqual(antigravitySelect.type, "select");

  // Antigravity fallback health check uses gemini.google.com/app (HTTP 200) to detect region blocks
  assert.strictEqual(antigravity.url, "https://gemini.google.com/app");
  assert.strictEqual(antigravity["expected-status"], "200");

  // Antigravity select wrapper defaults to Antigravity 自动备用 followed by full googlePool
  assert.strictEqual(antigravitySelect.proxies[0], "Antigravity 自动备用");
  assert.strictEqual(antigravitySelect.proxies.length, 16);

  // Excluded nodes must NOT appear in any failover pool
  const excluded = [
    "剩余流量：120 GB",
    "套餐到期：2027-01-01",
    "🇭🇰香港 01 | IEPL",
    "🇨🇳回国专线 01",
    "🇷🇺俄罗斯 01",
    "🇺🇸美国 01 | 0.01倍下载"
  ];
  for (const name of excluded) {
    assert.strictEqual(openai.proxies.indexOf(name), -1, `OpenAI pool should exclude ${name}`);
    assert.strictEqual(gemini.proxies.indexOf(name), -1, `Gemini pool should exclude ${name}`);
    assert.strictEqual(antigravitySelect.proxies.indexOf(name), -1, `Antigravity select should exclude ${name}`);
  }

  // All 12 clean nodes + 3 regional fallback groups = 15 items
  assert.strictEqual(openai.proxies.length, 15, "OpenAI pool should contain all 12 clean nodes + 3 regional groups");
  assert.strictEqual(gemini.proxies.length, 15, "Gemini pool should contain all 12 clean nodes + 3 regional groups");

  // Priority check:
  // OpenAI prefers US Sanwang first;
  // Gemini/Antigravity prefers JP AWS -> SG AWS -> JP Premium -> SG Premium -> US Premium -> US Sanwang
  assert.strictEqual(openai.proxies[0], "🇺🇸美国 01 | 三网推荐");
  assert.strictEqual(gemini.proxies[0], "🇯🇵AWS日本 01 | 电信移动联通推荐");
  assert.strictEqual(gemini.proxies[1], "🇸🇬AWS新加坡 01");
  assert.strictEqual(gemini.proxies[2], "🇯🇵日本 02 | 专线");
  assert.strictEqual(gemini.proxies[3], "🇸🇬狮城 02 | 原生");
  assert.strictEqual(gemini.proxies[4], "🇺🇸圣何塞 02 | IEPL专线");
  assert.strictEqual(gemini.proxies[5], "🇺🇸美国 01 | 三网推荐");
  assert.strictEqual(antigravity.proxies[0], "🇯🇵AWS日本 01 | 电信移动联通推荐");
  assert.strictEqual(antigravity.proxies[1], "🇸🇬AWS新加坡 01");

  // AI selector group exposes managed failover groups and Antigravity select wrapper
  const aiSelector = findGroup(cfg, "🤖AI网站");
  assert.ok(aiSelector.proxies.includes("OpenAI 自动备用"));
  assert.ok(aiSelector.proxies.includes("Gemini 自动备用"));
  assert.ok(aiSelector.proxies.includes("Antigravity 自动备用"));
  assert.ok(aiSelector.proxies.includes("Antigravity 节点"));
  assert.ok(aiSelector.proxies.includes("Trae 自动备用"));

  // Domestic protection rules & AI routing rules are prepended before existing rules
  assert.ok(cfg.rules.includes("DOMAIN-SUFFIX,qq.com,DIRECT"));
  assert.ok(cfg.rules.includes("DOMAIN-SUFFIX,weixin.qq.com,DIRECT"));
  assert.ok(cfg.rules.includes("DOMAIN-SUFFIX,chatgpt.com,OpenAI 自动备用"));
  assert.ok(cfg.rules.includes("DOMAIN-KEYWORD,cloudcode-pa,Antigravity 节点"));
  assert.ok(cfg.rules.includes("DOMAIN,generativelanguage.googleapis.com,Antigravity 节点"));
  assert.ok(cfg.rules.includes("DOMAIN,cloudaicompanion.googleapis.com,Antigravity 节点"));
  assert.ok(cfg.rules.includes("DOMAIN,geminiweb-pa.clients6.google.com,Gemini 自动备用"));
  assert.ok(cfg.rules.includes("DOMAIN-SUFFIX,trae.ai,Trae 自动备用"));

  // Existing subscription rules remain at the end
  assert.strictEqual(cfg.rules[cfg.rules.length - 2], "GEOIP,CN,DIRECT");
  assert.strictEqual(cfg.rules[cfg.rules.length - 1], "MATCH,🚀节点选择");

  console.log("[PASS] testFullCoverageAndPriority");
})();

// Test 2: Idempotency (running main twice must not duplicate groups or rules)
(function testIdempotency() {
  const once = main(createMockConfig(), "test-profile");
  const groupCountOnce = once["proxy-groups"].length;
  const ruleCountOnce = once.rules.length;

  const twice = main(once, "test-profile");
  assert.strictEqual(twice["proxy-groups"].length, groupCountOnce, "Group count must not grow on repeated runs");
  assert.strictEqual(twice.rules.length, ruleCountOnce, "Rule count must not grow on repeated runs");

  console.log("[PASS] testIdempotency");
})();

// Test 3: Graceful handling of minimal or empty configs
(function testEdgeCases() {
  assert.strictEqual(main(null), null);
  const empty = main({ proxies: [], "proxy-groups": [], rules: [] });
  assert.strictEqual(empty["proxy-groups"].length, 0);

  // Only blocked-region nodes -> falls back to allNames instead of crashing
  const hkOnly = main({
    proxies: [{ name: "🇭🇰香港 01", type: "ss" }],
    "proxy-groups": [],
    rules: []
  });
  const openai = findGroup(hkOnly, "OpenAI 自动备用");
  assert.deepStrictEqual(openai.proxies, ["🇭🇰香港 01"]);

  console.log("[PASS] testEdgeCases");
})();

// Test 4: Custom domains and toggle options
(function testCustomConfig() {
  const prevTrae = USER_CONFIG.enableTrae;
  const prevCustomGemini = USER_CONFIG.customDomains.gemini.slice();
  const prevCustomAg = USER_CONFIG.customDomains.antigravity.slice();
  try {
    USER_CONFIG.enableTrae = false;
    USER_CONFIG.customDomains.gemini = ["DOMAIN,my-custom-mcp.example.com"];
    USER_CONFIG.customDomains.antigravity = ["DOMAIN,custom-ag.example.com"];
    const cfg = main(createMockConfig(), "custom-profile");
    assert.strictEqual(findGroup(cfg, "Trae 自动备用"), undefined, "Trae group should be omitted when disabled");
    assert.ok(cfg.rules.includes("DOMAIN,my-custom-mcp.example.com,Gemini 自动备用"));
    assert.ok(cfg.rules.includes("DOMAIN,custom-ag.example.com,Antigravity 节点"));
  } finally {
    USER_CONFIG.enableTrae = prevTrae;
    USER_CONFIG.customDomains.gemini = prevCustomGemini;
    USER_CONFIG.customDomains.antigravity = prevCustomAg;
  }

  console.log("[PASS] testCustomConfig");
})();

console.log("All tests passed!");
