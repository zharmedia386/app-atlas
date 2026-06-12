import { describe, it, expect } from 'vitest';
import { isLocalTarget } from '../src/server.js';

describe('isLocalTarget', () => {
  // ---- allowed ----
  it('allows localhost http', () => {
    expect(isLocalTarget('http://localhost:3000/api')).toBe(true);
  });
  it('allows localhost https', () => {
    expect(isLocalTarget('https://localhost:8080/')).toBe(true);
  });
  it('allows 127.0.0.1', () => {
    expect(isLocalTarget('http://127.0.0.1:4000/health')).toBe(true);
  });
  it('allows 0.0.0.0', () => {
    expect(isLocalTarget('http://0.0.0.0:9000/')).toBe(true);
  });
  it('allows IPv6 loopback ::1', () => {
    expect(isLocalTarget('http://[::1]:3000/')).toBe(true);
  });
  it('allows .local TLD', () => {
    expect(isLocalTarget('http://myapp.local:3000/')).toBe(true);
  });
  it('allows .test TLD', () => {
    expect(isLocalTarget('http://service.test/ping')).toBe(true);
  });
  it('allows 192.168.x.x', () => {
    expect(isLocalTarget('http://192.168.1.100:8080/')).toBe(true);
  });
  it('allows 10.x.x.x', () => {
    expect(isLocalTarget('http://10.0.0.1/')).toBe(true);
  });
  it('allows 172.16.x.x', () => {
    expect(isLocalTarget('http://172.16.0.5/')).toBe(true);
  });
  it('allows 172.31.x.x', () => {
    expect(isLocalTarget('http://172.31.255.1/')).toBe(true);
  });

  // ---- rejected ----
  it('rejects example.com', () => {
    expect(isLocalTarget('https://example.com/')).toBe(false);
  });
  it('rejects 8.8.8.8', () => {
    expect(isLocalTarget('http://8.8.8.8/')).toBe(false);
  });
  it('rejects file: protocol', () => {
    expect(isLocalTarget('file:///etc/passwd')).toBe(false);
  });
  it('rejects ftp: protocol', () => {
    expect(isLocalTarget('ftp://localhost/')).toBe(false);
  });
  it('rejects 172.32.x.x (just outside private range)', () => {
    expect(isLocalTarget('http://172.32.0.1/')).toBe(false);
  });
  it('rejects 172.15.x.x (just before private range)', () => {
    expect(isLocalTarget('http://172.15.0.1/')).toBe(false);
  });
  it('rejects invalid URL', () => {
    expect(isLocalTarget('not-a-url')).toBe(false);
  });
  it('rejects public domain with local in name', () => {
    expect(isLocalTarget('https://notlocalhost.com/')).toBe(false);
  });
});
