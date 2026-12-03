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
});
