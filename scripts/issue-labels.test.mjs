import { describe, expect, test } from "bun:test";
import { cleanIssueBody, inferIssueLabels, LABEL_CATALOG } from "./lib/issue-labels.mjs";

describe("issue-labels", () => {
  test("cleanIssueBody strips bug template boilerplate and unfilled fields", () => {
    const body = [
      "**Language:** please write in English or Portuguese (Brazil).",
      "",
      "> **Do not paste** real mailbox passwords, tokens, real mail content.",
      "> Do not report security vulnerabilities here; see [SECURITY.md](SECURITY.md).",
      "",
      "## What happened / O que aconteceu",
      "A fonte pisca em telas 1x",
      "",
      "## Environment / Ambiente",
      "- UnificaMail version (Settings → About) / Versão (Configurações → Sobre): 0.6.0",
      "- How it was installed (dmg / exe / AppImage / deb / rpm / source build and commit) / Forma de instalação: dmg",
      "- OS and version, CPU architecture / Sistema operacional, versão e arquitetura da CPU: macOS 15 arm64",
      "- Provider type (a generic name is fine; do not write the real address) / Tipo de provedor (um nome genérico basta; não informe o endereço real):",
      "- Proxy in use (none / SOCKS5 / HTTP) / Uso de proxy (nenhum / SOCKS5 / HTTP): nenhum",
      "- Involves MCP? Name the client and version / Envolve MCP? Informe o cliente e a versão: none",
      "",
      "<!-- Screenshots, redacted log excerpts -->",
    ].join("\n");

    const cleaned = cleanIssueBody(body);
    expect(cleaned).not.toContain("AppImage");
    expect(cleaned).not.toContain("SOCKS5");
    expect(cleaned).not.toContain("MCP");
    expect(cleaned).toContain("dmg");
    expect(cleaned).toContain("macOS 15 arm64");

    const labels = inferIssueLabels({
      title: "Fonte piscando",
      body,
      existingLabels: ["bug"],
    });
    expect(labels).toContain("platform:macos");
    expect(labels).toContain("area:ui");
    expect(labels).not.toContain("platform:windows");
    expect(labels).not.toContain("platform:linux");
    expect(labels).not.toContain("area:mcp");
    expect(labels).not.toContain("area:accounts");
  });

  test("infers provider/account bug without adding enhancement when bug already exists", () => {
    const labels = inferIssueLabels({
      title: "Não consigo adicionar conta Gmail",
      body: "No Mail do Mac funciona, mas com a mesma configuração no UnificaMail falha o login (senha de aplicativo)",
      existingLabels: ["bug"],
    });
    expect(labels).toContain("area:accounts");
    expect(labels).not.toContain("bug");
    expect(labels).not.toContain("enhancement");
  });

  test("infers POP3 feature request and sync area", () => {
    const labels = inferIssueLabels({
      title: "Solicitação de recurso: suporte a POP3 para receber e-mails",
      body: "Gostaria de suporte a contas corporativas antigas que só oferecem POP3 (adicionar conta e sincronizar)",
      existingLabels: [],
    });
    expect(labels).toContain("enhancement");
    expect(labels).toContain("area:sync");
    expect(labels).toContain("area:accounts");
  });

  test("supports future self-hosted server and mobile platforms", () => {
    const serverLabels = inferIssueLabels({
      title: "Docker auto-hospedado: versão web com TOTP de dois fatores",
      body: "Gostaria de implantar o servidor em um NAS com docker-compose e proteger com TOTP",
      existingLabels: [],
    });
    expect(serverLabels).toContain("enhancement");
    expect(serverLabels).toContain("platform:server");
    expect(serverLabels).toContain("security");
    expect(serverLabels).not.toContain("area:compose");

    const mobileLabels = inferIssueLabels({
      title: "Planejar clientes Android e iOS e reduzir o consumo de bateria em segundo plano",
      body: "Gostaria de um APK Android e de uma versão TestFlight para iPhone, atenção à bateria",
      existingLabels: [],
    });
    expect(mobileLabels).toContain("platform:android");
    expect(mobileLabels).toContain("platform:ios");
    expect(mobileLabels).toContain("performance");
  });

  test("detects cross-cutting performance, security, documentation and accessibility labels", () => {
    const perf = inferIssueLabels({
      title: "Windows 11: rolagem lenta em caixa de entrada grande e alto uso de memória",
      body: "A lista trava depois de abrir milhares de e-mails",
      existingLabels: ["bug"],
    });
    expect(perf).toContain("platform:windows");
    expect(perf).toContain("performance");
    expect(perf).toContain("area:ui");

    const a11y = inferIssueLabels({
      title: "VoiceOver screen reader cannot read message list items",
      body: "Accessibility issue on macOS",
      existingLabels: ["bug"],
    });
    expect(a11y).toContain("accessibility");
    expect(a11y).toContain("platform:macos");
  });

  test("every label in LABEL_CATALOG has valid hex color and description", () => {
    for (const [name, meta] of Object.entries(LABEL_CATALOG)) {
      expect(name.length).toBeGreaterThan(0);
      expect(meta.color).toMatch(/^[0-9a-f]{6}$/i);
      expect(meta.description.length).toBeGreaterThan(0);
    }
  });
});
