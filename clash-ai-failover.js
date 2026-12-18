// Clash Verge Rev / Mihomo Global Extended Script
// Project: clash-ai-failover
// Dynamically builds full-coverage automatic failover pools for OpenAI / Codex,
// Gemini / AI Studio, Antigravity, and Trae across any Clash subscription,
// with a programmable select wrapper for Antigravity anti-region-block switching,
// while preserving domestic direct routing (QQ, WeChat, China apps) and normal browser access.

var USER_CONFIG = {
  // Health check settings for all AI failover groups
  interval: 120,       // Check interval in seconds
  timeout: 3500,       // Per-node health check timeout in ms
  lazy: false,         // Keep failover pools warm in background

  // Toggle optional groups and protections
  enableTrae: true,
  protectDomesticApps: true, // Ensure QQ / WeChat / Tenpay always stay DIRECT

  // Strategy group names
  groups: {
    openai: "OpenAI 自动备用",
    trae: "Trae 自动备用",
    gemini: "Gemini 自动备用",
    antigravity: "Antigravity 自动备用",
    antigravitySelect: "Antigravity 节点"
  },

  // Add your own extra domains here (exact DOMAIN or DOMAIN-SUFFIX rules)
  // Example: customDomains: { gemini: ["DOMAIN,my-mcp.example.workers.dev"] }
  customDomains: {
    openai: [],
    trae: [],
    gemini: [],
    antigravity: []
  }
};

function main(config, profileName) {
  try {
    if (!config || !Array.isArray(config.proxies) || config.proxies.length === 0) {
      return config;
    }

    var GROUP_NAME = USER_CONFIG.groups.openai;
    var TRAE_GROUP_NAME = USER_CONFIG.groups.trae;
    var GEMINI_GROUP_NAME = USER_CONFIG.groups.gemini;
    var ANTIGRAVITY_GROUP_NAME = USER_CONFIG.groups.antigravity;
    var ANTIGRAVITY_SELECT_NAME = USER_CONFIG.groups.antigravitySelect;

    // Filter patterns: exclude subscription info nodes, download/low-multiplier nodes, and AI-restricted regions
    var INFO_RE = /剩余|到期|官网|流量|重置|套餐|失联|公告|群|频道|邀请|返利|expire|traffic|reset/i;
    var DOWNLOAD_RE = /下载|0\.01倍|download/i;
    var BLOCKED_REGION_RE = /香港|澳门|中国|回国|俄罗斯|白俄罗斯|伊朗|朝鲜|委内瑞拉|\bHK\b|\bCN\b|\bRU\b|\bMO\b|Hong\s*Kong|Macau|China|Russia/i;

    // Region classification patterns
    var US_RE = /美国|圣何塞|洛杉矶|西雅图|纽约|芝加哥|达拉斯|硅谷|\bUS\b|\bUSA\b|United\s*States|San\s*Jose|Los\s*Angeles/i;
    var JP_RE = /日本|东京|大阪|\bJP\b|Japan|Tokyo|Osaka/i;
    var SG_RE = /新加坡|狮城|\bSG\b|Singapore/i;
    var OTHER_SUPPORTED_RE = /台湾|韩国|英国|德国|荷兰|加拿大|澳洲|澳大利亚|\bTW\b|\bKR\b|\bUK\b|\bGB\b|\bDE\b|\bNL\b|\bCA\b|\bAU\b|Taiwan|Korea|London|Frankfurt/i;

    // Quality tier patterns
    var AWS_RE = /AWS/i;
    var PREMIUM_RE = /三网推荐|电信移动联通推荐|电信联通移动推荐|电信联通推荐|AWS|专线|IEPL|IPLC|住宅|原生/i;
    var SANWANG_RE = /三网推荐/i;

    var allNames = [];
    var cleanNames = [];
    var i;
    for (i = 0; i < config.proxies.length; i++) {
      var p = config.proxies[i];
      if (!p || !p.name || typeof p.name !== "string") continue;
      var pname = p.name;
      if (INFO_RE.test(pname)) continue;
      allNames.push(pname);
      if (DOWNLOAD_RE.test(pname) || BLOCKED_REGION_RE.test(pname)) continue;
      cleanNames.push(pname);
    }

    function addUniqueTo(target, name) {
      if (name && target.indexOf(name) === -1) {
        target.push(name);
      }
    }

    function appendAllTo(target, list) {
      if (!list || list.length === 0) return;
      for (var j = 0; j < list.length; j++) {
        addUniqueTo(target, list[j]);
      }
    }

    // Bucket clean nodes by region and line quality
    var usSanwang = [];
    var usPremium = [];
    var usOther = [];
    var jpAws = [];
    var jpPremium = [];
    var jpOther = [];
    var sgAws = [];
    var sgPremium = [];
    var sgOther = [];
    var otherSupported = [];
    var remainingClean = [];

    for (i = 0; i < cleanNames.length; i++) {
      var n = cleanNames[i];
      if (US_RE.test(n)) {
        if (SANWANG_RE.test(n)) {
          usSanwang.push(n);
        } else if (PREMIUM_RE.test(n)) {
          usPremium.push(n);
        } else {
          usOther.push(n);
        }
      } else if (JP_RE.test(n)) {
        if (AWS_RE.test(n)) {
          jpAws.push(n);
        } else if (PREMIUM_RE.test(n)) {
          jpPremium.push(n);
        } else {
          jpOther.push(n);
        }
      } else if (SG_RE.test(n)) {
        if (AWS_RE.test(n)) {
          sgAws.push(n);
        } else if (PREMIUM_RE.test(n)) {
          sgPremium.push(n);
        } else {
          sgOther.push(n);
        }
      } else if (OTHER_SUPPORTED_RE.test(n)) {
        otherSupported.push(n);
      } else {
        remainingClean.push(n);
      }
    }

    if (!Array.isArray(config["proxy-groups"])) {
      config["proxy-groups"] = [];
    }

    var managedNames = [
      GROUP_NAME,
      GEMINI_GROUP_NAME,
      ANTIGRAVITY_GROUP_NAME,
      ANTIGRAVITY_SELECT_NAME
    ];
    if (USER_CONFIG.enableTrae) {
      managedNames.push(TRAE_GROUP_NAME);
    }

    var existingGroupNames = [];
    for (i = 0; i < config["proxy-groups"].length; i++) {
      var g = config["proxy-groups"][i];
      if (g && g.name && managedNames.indexOf(g.name) === -1) {
        existingGroupNames.push(g.name);
      }
    }

    function appendMatchingRegionalGroups(target, patterns) {
      for (var pIdx = 0; pIdx < patterns.length; pIdx++) {
        for (var gIdx = 0; gIdx < existingGroupNames.length; gIdx++) {
          if (patterns[pIdx].test(existingGroupNames[gIdx])) {
            addUniqueTo(target, existingGroupNames[gIdx]);
          }
        }
      }
    }

    // --- Pool 1: OpenAI / Codex / Trae ---
    // Priority: US (Sanwang -> Premium -> Other) -> JP (AWS -> Premium) -> SG (AWS -> Premium)
    //           -> JP Other -> SG Other -> Other Supported Regions -> Remaining Clean -> Regional Groups
    var openaiPool = [];
    appendAllTo(openaiPool, usSanwang);
    appendAllTo(openaiPool, usPremium);
    appendAllTo(openaiPool, usOther);
    appendAllTo(openaiPool, jpAws);
    appendAllTo(openaiPool, jpPremium);
    appendAllTo(openaiPool, sgAws);
    appendAllTo(openaiPool, sgPremium);
    appendAllTo(openaiPool, jpOther);
    appendAllTo(openaiPool, sgOther);
    appendAllTo(openaiPool, otherSupported);
    appendAllTo(openaiPool, remainingClean);
    appendMatchingRegionalGroups(openaiPool, [
      /美国节点|🇺🇸/,
      /日本节点|🇯🇵/,
      /狮城节点|新加坡节点|🇸🇬/
    ]);
    if (openaiPool.length === 0) {
      appendAllTo(openaiPool, cleanNames.length > 0 ? cleanNames : allNames);
    }
    if (openaiPool.length === 0) {
      return config;
    }

    // --- Pool 2: Gemini / Antigravity ---
    // Prioritize JP AWS and SG AWS first to avoid Google "User location is not supported"
    // on certain US/shared-IP routes.
    // Priority: JP AWS -> SG AWS -> JP Premium -> SG Premium -> US Premium -> US Sanwang
    //           -> JP Other -> SG Other -> US Other -> Other Supported Regions -> Remaining Clean -> Regional Groups
    var googlePool = [];
    appendAllTo(googlePool, jpAws);
    appendAllTo(googlePool, sgAws);
    appendAllTo(googlePool, jpPremium);
    appendAllTo(googlePool, sgPremium);
    appendAllTo(googlePool, usPremium);
    appendAllTo(googlePool, usSanwang);
    appendAllTo(googlePool, jpOther);
    appendAllTo(googlePool, sgOther);
    appendAllTo(googlePool, usOther);
    appendAllTo(googlePool, otherSupported);
    appendAllTo(googlePool, remainingClean);
    appendMatchingRegionalGroups(googlePool, [
      /日本节点|🇯🇵/,
      /狮城节点|新加坡节点|🇸🇬/,
      /美国节点|🇺🇸/
    ]);
    if (googlePool.length === 0) {
      googlePool = openaiPool.slice();
    }

    var openaiGroup = {
      name: GROUP_NAME,
      type: "fallback",
      url: "https://chatgpt.com/api/auth/session",
      "expected-status": "200",
      interval: USER_CONFIG.interval,
      timeout: USER_CONFIG.timeout,
      lazy: USER_CONFIG.lazy,
      proxies: openaiPool
    };

    var traeGroup = {
      name: TRAE_GROUP_NAME,
      type: "fallback",
      url: "https://www.trae.ai",
      "expected-status": "200/301/302/307/308",
      interval: USER_CONFIG.interval,
      timeout: USER_CONFIG.timeout,
      lazy: USER_CONFIG.lazy,
      proxies: openaiPool.slice()
    };

    // Select wrapper for Antigravity so external scripts / users can switch nodes on region blocks
    // while defaulting to the automatic fallback pool.
    var antigravitySelectGroup = {
      name: ANTIGRAVITY_SELECT_NAME,
      type: "select",
      proxies: [ANTIGRAVITY_GROUP_NAME].concat(googlePool)
    };

    // Use gemini.google.com/app (HTTP 200) instead of a 404 endpoint so region-blocked/CN-attributed IPs fail health checks
    var antigravityGroup = {
      name: ANTIGRAVITY_GROUP_NAME,
      type: "fallback",
      url: "https://gemini.google.com/app",
      "expected-status": "200",
      interval: USER_CONFIG.interval,
      timeout: USER_CONFIG.timeout,
      lazy: USER_CONFIG.lazy,
      proxies: googlePool.slice()
    };

    var geminiGroup = {
      name: GEMINI_GROUP_NAME,
      type: "fallback",
      url: "https://gemini.google.com/app",
      "expected-status": "200",
      interval: USER_CONFIG.interval,
      timeout: USER_CONFIG.timeout,
      lazy: USER_CONFIG.lazy,
      proxies: googlePool.slice()
    };

    // Idempotent insertion of managed failover groups
    var filteredGroups = [];
    for (i = 0; i < config["proxy-groups"].length; i++) {
      var grp = config["proxy-groups"][i];
      if (grp && managedNames.indexOf(grp.name) === -1) {
        filteredGroups.push(grp);
      }
    }
    filteredGroups.unshift(geminiGroup);
    filteredGroups.unshift(antigravityGroup);
    filteredGroups.unshift(antigravitySelectGroup);
    if (USER_CONFIG.enableTrae) {
      filteredGroups.unshift(traeGroup);
    }
    filteredGroups.unshift(openaiGroup);

    // Expose managed failover groups at the top of common AI selector groups if present
    var AI_SELECTOR_RE = /^(🤖\s*AI.*|AI|OpenAI|ChatGPT)$/i;
    var aiExpose = [ANTIGRAVITY_SELECT_NAME, ANTIGRAVITY_GROUP_NAME, GEMINI_GROUP_NAME];
    if (USER_CONFIG.enableTrae) {
      aiExpose.push(TRAE_GROUP_NAME);
    }
    aiExpose.push(GROUP_NAME);

    for (i = 0; i < filteredGroups.length; i++) {
      if (
        filteredGroups[i] &&
        managedNames.indexOf(filteredGroups[i].name) === -1 &&
        AI_SELECTOR_RE.test(filteredGroups[i].name) &&
        Array.isArray(filteredGroups[i].proxies)
      ) {
        for (var e = 0; e < aiExpose.length; e++) {
          if (filteredGroups[i].proxies.indexOf(aiExpose[e]) === -1) {
            filteredGroups[i].proxies.unshift(aiExpose[e]);
          }
        }
      }
    }
    config["proxy-groups"] = filteredGroups;

    // Build high-priority routing rules
    var managedRules = [];

    // Optional: guarantee QQ / WeChat / domestic messaging apps always stay DIRECT
    if (USER_CONFIG.protectDomesticApps) {
      managedRules = managedRules.concat([
        "DOMAIN-SUFFIX,qq.com,DIRECT",
        "DOMAIN-SUFFIX,qpic.cn,DIRECT",
        "DOMAIN-SUFFIX,qlogo.cn,DIRECT",
        "DOMAIN-SUFFIX,gtimg.cn,DIRECT",
        "DOMAIN-SUFFIX,weixin.qq.com,DIRECT",
        "DOMAIN-SUFFIX,wx.qq.com,DIRECT",
        "DOMAIN-SUFFIX,wechat.com,DIRECT",
        "DOMAIN-SUFFIX,servicewechat.com,DIRECT",
        "DOMAIN-SUFFIX,weixinbridge.com,DIRECT",
        "DOMAIN-SUFFIX,tenpay.com,DIRECT"
      ]);
    }

    // OpenAI / Codex / ChatGPT
    managedRules = managedRules.concat([
      "DOMAIN-SUFFIX,chatgpt.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,openai.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,oaistatic.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,oaiusercontent.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,chatgpt.site," + GROUP_NAME,
      "DOMAIN-SUFFIX,oaistatsig.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,openaiapi-site.azureedge.net," + GROUP_NAME,
      "DOMAIN-SUFFIX,sora.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,oai.dev," + GROUP_NAME,
      "DOMAIN,oaisidekickupdates.blob.core.windows.net," + GROUP_NAME,
      "DOMAIN-SUFFIX,auth0.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,identrust.com," + GROUP_NAME,
      "DOMAIN-SUFFIX,featuregates.org," + GROUP_NAME,
      "DOMAIN-SUFFIX,events.statsigapi.net," + GROUP_NAME,
      "DOMAIN-KEYWORD,openai," + GROUP_NAME
    ]);

    // Trae
    if (USER_CONFIG.enableTrae) {
      managedRules = managedRules.concat([
        "DOMAIN-SUFFIX,trae.ai," + TRAE_GROUP_NAME,
        "DOMAIN-SUFFIX,marscode.com," + TRAE_GROUP_NAME
      ]);
    }

    // Antigravity (routed through programmable select wrapper)
    managedRules = managedRules.concat([
      "DOMAIN-KEYWORD,cloudcode-pa," + ANTIGRAVITY_SELECT_NAME,
      "DOMAIN,generativelanguage.googleapis.com," + ANTIGRAVITY_SELECT_NAME,
      "DOMAIN,cloudaicompanion.googleapis.com," + ANTIGRAVITY_SELECT_NAME,
      "DOMAIN,jetski-webchannel.googleapis.com," + ANTIGRAVITY_SELECT_NAME,
      "DOMAIN,aicode.googleapis.com," + ANTIGRAVITY_SELECT_NAME,
      "DOMAIN,accounts.google.com," + ANTIGRAVITY_SELECT_NAME,
      "DOMAIN,oauth2.googleapis.com," + ANTIGRAVITY_SELECT_NAME,
      "DOMAIN,www.googleapis.com," + ANTIGRAVITY_SELECT_NAME
    ]);

    // Gemini & AI Studio / NotebookLM
    managedRules = managedRules.concat([
      "DOMAIN-SUFFIX,gemini.google.com," + GEMINI_GROUP_NAME,
      "DOMAIN,geminiweb-pa.clients6.google.com," + GEMINI_GROUP_NAME,
      "DOMAIN,alkalimakersuite-pa.clients6.google.com," + GEMINI_GROUP_NAME,
      "DOMAIN,proactivebackend-pa.googleapis.com," + GEMINI_GROUP_NAME,
      "DOMAIN,geller-pa.googleapis.com," + GEMINI_GROUP_NAME,
      "DOMAIN,waa-pa.googleapis.com," + GEMINI_GROUP_NAME,
      "DOMAIN,aistudio.google.com," + GEMINI_GROUP_NAME,
      "DOMAIN,ai.google.dev," + GEMINI_GROUP_NAME,
      "DOMAIN,bard.google.com," + GEMINI_GROUP_NAME,
      "DOMAIN,makersuite.google.com," + GEMINI_GROUP_NAME,
      "DOMAIN,notebooklm.google.com," + GEMINI_GROUP_NAME,
      "DOMAIN-SUFFIX,deepmind.com," + GEMINI_GROUP_NAME,
      "DOMAIN-SUFFIX,deepmind.google," + GEMINI_GROUP_NAME,
      "DOMAIN,gemini.gstatic.com," + GEMINI_GROUP_NAME
    ]);

    // Append user-defined custom domains
    function appendCustomRules(entries, targetGroup) {
      if (!Array.isArray(entries)) return;
      for (var c = 0; c < entries.length; c++) {
        var entry = entries[c];
        if (typeof entry === "string" && entry.length > 0) {
          managedRules.push(entry + "," + targetGroup);
        }
      }
    }
    if (USER_CONFIG.customDomains) {
      appendCustomRules(USER_CONFIG.customDomains.openai, GROUP_NAME);
      if (USER_CONFIG.enableTrae) {
        appendCustomRules(USER_CONFIG.customDomains.trae, TRAE_GROUP_NAME);
      }
      appendCustomRules(USER_CONFIG.customDomains.antigravity, ANTIGRAVITY_SELECT_NAME);
      appendCustomRules(USER_CONFIG.customDomains.gemini, GEMINI_GROUP_NAME);
    }

    if (!Array.isArray(config.rules)) {
      config.rules = [];
    }
    var remainingRules = [];
    for (i = 0; i < config.rules.length; i++) {
      if (managedRules.indexOf(config.rules[i]) === -1) {
        remainingRules.push(config.rules[i]);
      }
    }
    config.rules = managedRules.concat(remainingRules);

    return config;
  } catch (e) {
    return config;
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { main: main, USER_CONFIG: USER_CONFIG };
}
