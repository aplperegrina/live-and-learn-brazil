/* WebMCP (29/12/2026): registra no navegador as ferramentas que um assistente de IA pode usar nesta página.
   São as mesmas do servidor MCP (/mcp, api/mcp.php), que responde a cada chamada: só leitura, com os dados
   públicos do site. Nada é enviado enquanto um assistente não chama uma ferramenta.

   A lista entre as marcas é gravada por scripts/seo-boletins.py a partir de api/ferramentas.json.

   A especificação ainda muda: navigator.modelContext é a forma mais usada; window.toolManager, a do rascunho
   de dez/2026. Num navegador sem nenhuma das duas, este arquivo não faz nada. */
(function () {
  'use strict';
  var FERRAMENTAS = /* ferramentas:inicio */[
  {
    "name": "search_building_sales",
    "title": "Recorded apartment sales by building",
    "description": "Look up the sales recorded in City of São Paulo ITBI property-transfer records since 2024 for one building, by street and number, grouped by floor plan with lowest, median and highest price in BRL. Covers the bulletin neighborhoods only (Brooklin, Campo Belo, Alto da Boa Vista, Morumbi, Cidade Jardim, Vila Andrade, Itaim Bibi, Vila Olímpia, Vila Nova Conceição, Moema, Jardins, Pinheiros, Vila Madalena, Alto de Pinheiros, Vila Leopoldina, Alto da Lapa). Without a number, or when no sale is recorded at that number, it returns the buildings on the street to choose from. Past sales do not value a specific unit.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "street": {
          "type": "string",
          "minLength": 2,
          "maxLength": 120,
          "description": "Street name in São Paulo, for example \"Rua Bandeira Paulista\"."
        },
        "number": {
          "type": "integer",
          "minimum": 1,
          "maximum": 99999,
          "description": "Street number of the building."
        }
      },
      "required": [
        "street"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "get_neighborhood_prices",
    "title": "Price per m² by neighborhood",
    "description": "Median apartment price per m² of estimated private area, in BRL, for the São Paulo areas with a bulletin: last 12 months, change over the previous 12 months, number of sales and yearly history since 2021. Without a neighborhood, returns the latest figures for every area.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "neighborhood": {
          "type": "string",
          "maxLength": 80,
          "description": "Neighborhood name, for example \"Brooklin\", \"Moema\" or \"Vila Madalena\". Omit to compare all areas."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "get_market_rates",
    "title": "Brazilian rates that affect real estate",
    "description": "Latest values of the rates shown on the market panel: Selic, average mortgage rate, TR, USD/BRL (PTAX), IPCA, IGP-M and INCC from the Central Bank of Brazil, plus residential rents in São Paulo (IVAR from FGV and FipeZap from Fipe), each with its reference date.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    }
  },
  {
    "name": "list_homes_for_sale",
    "title": "Homes for sale selected by the broker",
    "description": "List the apartments for sale selected by the broker Andrea Longobardi in Brooklin, Itaim Bibi and Vila Olímpia, with area, bedrooms, parking spaces and asking price in BRL. Street addresses are not published. Asking prices and availability change: confirm with the broker.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "neighborhood": {
          "type": "string",
          "enum": [
            "brooklin",
            "itaim-bibi",
            "vila-olimpia"
          ],
          "description": "Limit to one neighborhood."
        },
        "max_price_brl": {
          "type": "number",
          "minimum": 0,
          "description": "Highest asking price, in BRL."
        },
        "min_bedrooms": {
          "type": "integer",
          "minimum": 0,
          "maximum": 10,
          "description": "Fewest bedrooms."
        },
        "min_area_m2": {
          "type": "number",
          "minimum": 0,
          "description": "Smallest usable area, in m²."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 70,
          "default": 20,
          "description": "How many homes to return."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "get_broker_contact",
    "title": "Contact the broker",
    "description": "Contact details, license number, languages and page links of Andrea Longobardi, the licensed real estate broker who publishes this site. This tool sends no message.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    }
  }
]/* ferramentas:fim */;
  var VERSAO = '2026-07-28', META = 'io.modelcontextprotocol/', pedido = 0;

  function chamar(nome, args, sinal) {
    var meta = {};
    meta[META + 'protocolVersion'] = VERSAO;
    meta[META + 'clientInfo'] = { name: 'webmcp', version: '1.0.0' };
    meta[META + 'clientCapabilities'] = {};
    return fetch('/mcp', {
      method: 'POST',
      credentials: 'omit',
      signal: sinal,
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'MCP-Protocol-Version': VERSAO, 'Mcp-Method': 'tools/call', 'Mcp-Name': nome },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++pedido, method: 'tools/call', params: { name: nome, arguments: args || {}, _meta: meta } })
    }).then(function (r) { return r.json(); }).then(function (m) {
      if (m.error) throw new Error(m.error.message);
      return m.result;
    });
  }

  /* registerTool pode lançar na hora ou recusar a promessa (nome já registrado, por exemplo) */
  function registrar(alvo, ferramenta) {
    try { Promise.resolve(alvo.registerTool(ferramenta)).catch(function () {}); } catch (e) { /* segue para a próxima */ }
  }

  var contextos = [];
  [navigator.modelContext, document.modelContext].forEach(function (c) {
    if (c && typeof c.registerTool === 'function' && contextos.indexOf(c) < 0) contextos.push(c);
  });
  var gerente = window.toolManager;

  FERRAMENTAS.forEach(function (f) {
    contextos.forEach(function (c) {
      registrar(c, {
        name: f.name, title: f.title, description: f.description, inputSchema: f.inputSchema, annotations: { readOnlyHint: true },
        execute: function (args) {
          return chamar(f.name, args).then(function (r) { return { content: r.content, structuredContent: r.structuredContent, isError: !!r.isError }; });
        }
      });
    });
    if (gerente && typeof gerente.registerTool === 'function' && contextos.indexOf(gerente) < 0) {
      registrar(gerente, {
        name: f.name,
        naturalLanguageProperties: { title: f.title, description: f.description, inputSchema: f.inputSchema, annotations: { effectHint: 'none' } },
        execute: function (args, opcoes) {
          return chamar(f.name, args, opcoes && opcoes.signal).then(function (r) {
            if (r.isError) throw new Error(r.content[0].text);
            return r.structuredContent;
          });
        }
      });
    }
  });
})();
