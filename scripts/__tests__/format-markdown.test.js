// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatMarkdownContent } from '../format-markdown.mjs';

describe('formatMarkdownContent', () => {
  it('adds CJK/Latin spacing in prose while preserving fenced code, inline code, HTML, and link URLs', () => {
    const input = [
      '在Web3世界中使用MetaMask连接Ethereum主网。',
      '',
      '参考[官方文档](https://bhbtc.xyz/zh/learn/module-1/1-1?foo=中文参数)以及 `window.ethereum.request()`。',
      '',
      '<merkle-tree-builder></merkle-tree-builder>',
      '',
      '```solidity',
      '// 代码块内保持原样: uint256余额=100;',
      'string memory greeting = "你好Web3";',
      '```',
    ].join('\n');

    const output = formatMarkdownContent(input);

    expect(output).toContain('在 Web3 世界中使用 MetaMask 连接 Ethereum 主网。');
    expect(output).toContain('(https://bhbtc.xyz/zh/learn/module-1/1-1?foo=中文参数)');
    expect(output).toContain('`window.ethereum.request()`');
    expect(output).toContain('<merkle-tree-builder></merkle-tree-builder>');
    expect(output).toContain('// 代码块内保持原样: uint256余额=100;');
    expect(output).toContain('string memory greeting = "你好Web3";');
  });

  it('preserves bold, italic, strikethrough, badges, anchors, HTML images, and bare URLs without inserting breaking spaces', () => {
    const input = [
      '![status](https://img.shields.io/badge/状态-已完成-success)',
      '![encoded](https://img.shields.io/badge/%E7%8A%B6%E6%80%81-%E5%B7%B2%E5%AE%8C%E6%88%90-success)',
      '- [什么是DAO](#什么是-dao)',
      '',
      '**常用EVM网络信息**：这是*斜体Web3*和~~旧版ERC20~~，以及**恒定乘积公式 x*y=k**。',
      '1. **第一步**：安装MetaMask，访问 https://example.com/文档/指南 查看。',
      '参考 [Wikipedia](https://en.wikipedia.org/wiki/SHA-2_(cryptography))。',
      '<div align="center"><img src="./img/phantom钱包界面.jpg" width="500" /></div>',
      '',
      '  ```python',
      "  print(scenario['情况'])",
      '  ```',
    ].join('\n');

    const output = formatMarkdownContent(input);

    expect(output).toContain('![status](https://img.shields.io/badge/状态-已完成-success)');
    expect(output).toContain(
      '![encoded](https://img.shields.io/badge/%E7%8A%B6%E6%80%81-%E5%B7%B2%E5%AE%8C%E6%88%90-success)'
    );
    expect(output).toContain('- [什么是 DAO](#什么是-dao)');
    expect(output).toContain(
      '**常用 EVM 网络信息**：这是*斜体 Web3*和~~旧版 ERC20~~，以及**恒定乘积公式 x*y=k**。'
    );
    expect(output).toContain(
      '1. **第一步**：安装 MetaMask，访问 https://example.com/文档/指南 查看。'
    );
    expect(output).toContain('(https://en.wikipedia.org/wiki/SHA-2_(cryptography))');
    expect(output).toContain(
      '<div align="center"><img src="./img/phantom钱包界面.jpg" width="500" /></div>'
    );
    expect(output).toContain("  print(scenario['情况'])");
    // Must be 100% idempotent
    expect(formatMarkdownContent(output)).toBe(output);
  });

  it('preserves fenced code blocks inside blockquotes without mutating code strings', () => {
    const input = [
      '> 在引用块外添加Web3空格：',
      '> ```js',
      '> const greeting = "你好Web3";',
      '> const url = "https://example.com/路径/测试";',
      '> ```',
      '> 引用块外继续添加Ethereum空格。',
    ].join('\n');

    const output = formatMarkdownContent(input);

    expect(output).toContain('> 在引用块外添加 Web3 空格：');
    expect(output).toContain('> const greeting = "你好Web3";');
    expect(output).toContain('> const url = "https://example.com/路径/测试";');
    expect(output).toContain('> 引用块外继续添加 Ethereum 空格。');
    expect(formatMarkdownContent(output)).toBe(output);
  });
});
