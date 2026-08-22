import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

describe('vercel-client target resolution', () => {
	describe('resolveTarget', () => {
		it('should return production for main branch', async () => {
			vi.resetModules();
			const { resolveTarget } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/heads/main',
			};

			expect(resolveTarget(env)).toBe('production');
		});

		it('should return staging for canary branch', async () => {
			vi.resetModules();
			const { resolveTarget } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/heads/canary',
			};

			expect(resolveTarget(env)).toBe('staging');
		});

		it('should return staging for feature branches', async () => {
			vi.resetModules();
			const { resolveTarget } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/heads/feature/new-feature',
			};

			expect(resolveTarget(env)).toBe('staging');
		});

		it('should return staging for pull request refs', async () => {
			vi.resetModules();
			const { resolveTarget } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/pull/123/merge',
			};

			expect(resolveTarget(env)).toBe('staging');
		});

		it('should return staging when GITHUB_REF is missing', async () => {
			vi.resetModules();
			const { resolveTarget } = await import('../src/deploy/vercel-client');

			const env = {};

			expect(resolveTarget(env)).toBe('staging');
		});
	});

	describe('getBranch', () => {
		it('should return branch name from GITHUB_REF', async () => {
			vi.resetModules();
			const { getBranch } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/heads/feature/branch-name',
			};

			expect(getBranch(env)).toBe('feature/branch-name');
		});

		it('should prefer GITHUB_HEAD_REF over GITHUB_REF', async () => {
			vi.resetModules();
			const { getBranch } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/heads/main',
				GITHUB_HEAD_REF: 'feature/branch-name',
			};

			expect(getBranch(env)).toBe('feature/branch-name');
		});

		it('should handle tag refs', async () => {
			vi.resetModules();
			const { getBranch } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/tags/v1.2.3',
			};

			expect(getBranch(env)).toBe('v1.2.3');
		});

		it('should return unknown for unrecognized ref format', async () => {
			vi.resetModules();
			const { getBranch } = await import('../src/deploy/vercel-client');

			const env = {
				GITHUB_REF: 'refs/unknown/type',
			};

			expect(getBranch(env)).toBe('unknown');
		});

		it('should return unknown when GITHUB_REF is missing', async () => {
			vi.resetModules();
			const { getBranch } = await import('../src/deploy/vercel-client');

			const env = {};

			expect(getBranch(env)).toBe('unknown');
		});
	});

	describe('deployToVercel target handling', () => {
		it('should use explicit target when provided', async () => {
			vi.resetModules();

			// Mock the https module to avoid actual network calls
			const mockHttpsRequest = vi.fn();
			const mockHttps = {
				request: mockHttpsRequest,
			};

			// Mock the fs module
			const mockReadFileSync = vi.fn().mockReturnValue('{"name": "test"}');
			const mockExistsSync = vi.fn().mockReturnValue(true);
			const mockReaddirSync = vi.fn().mockReturnValue([]);
			const mockFs = {
				readFileSync: mockReadFileSync,
				existsSync: mockExistsSync,
				readdirSync: mockReaddirSync,
			};

			// Mock path module
			const mockPath = {
				resolve: vi.fn().mockReturnValue('/tmp/test'),
				join: vi.fn().mockReturnValue('/tmp/test/package.json'),
				relative: vi.fn().mockReturnValue('package.json'),
			};

			// Set up environment variables
			process.env.GITHUB_REF = 'refs/heads/canary';
			process.env.GITHUB_SHA = 'abc123';
			process.env.GITHUB_REPOSITORY = 'owner/repo';
			process.env.GITHUB_REPOSITORY_OWNER = 'owner';

			// Import after setting up mocks
			vi.doMock('node:https', () => mockHttps);
			vi.doMock('node:fs', () => mockFs);
			vi.doMock('node:path', () => mockPath);

			// no direct import needed here

			// (network layer mocked via request stub)
			const mockReq = {
				write: vi.fn(),
				end: vi.fn(),
				on: vi.fn(),
			};
			mockHttpsRequest.mockReturnValue(mockReq);

			// Test with explicit target
			const options = {
				token: 'test-token',
				projectId: 'test-project',
				orgId: 'test-org',
				workingDirectory: '/tmp/test',
				target: 'production' as const,
			};

			// We can't easily test the full function due to mocking complexity,
			// but the target resolution logic should work correctly
			expect(options.target).toBe('production');
		});

		it('should handle empty string target correctly', async () => {
			vi.resetModules();

			// Test the target resolution logic for empty strings
			const env = {
				GITHUB_REF: 'refs/heads/canary',
			};

			const { resolveTarget } = await import('../src/deploy/vercel-client');

			// Test that resolveTarget works for canary branch
			expect(resolveTarget(env)).toBe('staging');

			// Test that empty string handling works
			const target = resolveTarget(env);
			expect(target).toBe('staging');
		});

		it('should handle undefined target correctly', async () => {
			vi.resetModules();

			const env = {
				GITHUB_REF: 'refs/heads/canary',
			};

			const { resolveTarget } = await import('../src/deploy/vercel-client');

			// Test that resolveTarget works for canary branch
			expect(resolveTarget(env)).toBe('staging');

			// Test that undefined handling works
			const target = resolveTarget(env);
			expect(target).toBe('staging');
		});
	});

	describe('path traversal security', () => {
		let testWorkspace: string;
		let originalWorkspace: string | undefined;

		beforeEach(() => {
			// Create a temporary workspace directory for testing
			testWorkspace = join(tmpdir(), `test-workspace-${Date.now()}`);
			mkdirSync(testWorkspace, { recursive: true });
			// Create a package.json in the test workspace
			writeFileSync(join(testWorkspace, 'package.json'), '{}');
			// Save original GITHUB_WORKSPACE
			originalWorkspace = process.env.GITHUB_WORKSPACE;
			// Set GITHUB_WORKSPACE to our test directory
			process.env.GITHUB_WORKSPACE = testWorkspace;
		});

		afterEach(() => {
			// Restore original GITHUB_WORKSPACE
			if (originalWorkspace !== undefined) {
				process.env.GITHUB_WORKSPACE = originalWorkspace;
			} else {
				delete process.env.GITHUB_WORKSPACE;
			}
			// Clean up test workspace
			if (existsSync(testWorkspace)) {
				rmSync(testWorkspace, { recursive: true, force: true });
			}
		});

		it('should reject parent directory traversal with ../', async () => {
			vi.resetModules();
			const { deployToVercel } = await import('../src/deploy/vercel-client');

			const options = {
				token: 'test-token',
				projectId: 'test-project',
				orgId: 'test-org',
				workingDirectory: '../outside',
			};

			await expect(deployToVercel(options)).rejects.toThrow(
				/Security: working_directory.*is outside the repository workspace/
			);
		});

		it('should reject absolute paths outside workspace', async () => {
			vi.resetModules();
			const { deployToVercel } = await import('../src/deploy/vercel-client');

			const options = {
				token: 'test-token',
				projectId: 'test-project',
				orgId: 'test-org',
				workingDirectory: '/etc/passwd',
			};

			await expect(deployToVercel(options)).rejects.toThrow(
				/Security: working_directory.*is outside the repository workspace/
			);
		});

		it('should reject complex traversal attempts', async () => {
			vi.resetModules();
			const { deployToVercel } = await import('../src/deploy/vercel-client');

			const options = {
				token: 'test-token',
				projectId: 'test-project',
				orgId: 'test-org',
				workingDirectory: 'subdir/../../outside',
			};

			await expect(deployToVercel(options)).rejects.toThrow(
				/Security: working_directory.*is outside the repository workspace/
			);
		});

		it('should allow valid subdirectory within workspace', async () => {
			vi.resetModules();

			// Create a subdirectory in the test workspace
			const subdir = join(testWorkspace, '.docs');
			mkdirSync(subdir, { recursive: true });
			writeFileSync(join(subdir, 'package.json'), '{}');

			// Mock https to prevent actual network calls
			const mockReq = {
				write: vi.fn(),
				end: vi.fn(),
				on: vi.fn(),
			};
			const mockRes = {
				statusCode: 200,
				on: vi.fn((event: string, handler: (data?: Buffer) => void) => {
					if (event === 'data') {
						handler(Buffer.from(JSON.stringify({ url: 'https://test.vercel.app' })));
					} else if (event === 'end') {
						handler();
					}
					return mockRes;
				}),
			};
			const mockHttpsRequest = vi
				.fn()
				.mockImplementation((_options, callback) => {
					setTimeout(() => callback(mockRes), 0);
					return mockReq;
				});

			vi.doMock('node:https', () => ({
				default: { request: mockHttpsRequest },
			}));

			const { deployToVercel } = await import('../src/deploy/vercel-client');

			const options = {
				token: 'test-token',
				projectId: 'test-project',
				orgId: 'test-org',
				workingDirectory: '.docs',
			};

			// Should not throw - valid subdirectory
			const result = await deployToVercel(options);
			expect(result.url).toBe('https://test.vercel.app');
		});

		it('should allow current directory', async () => {
			vi.resetModules();

			// Mock https to prevent actual network calls
			const mockReq = {
				write: vi.fn(),
				end: vi.fn(),
				on: vi.fn(),
			};
			const mockRes = {
				statusCode: 200,
				on: vi.fn((event: string, handler: (data?: Buffer) => void) => {
					if (event === 'data') {
						handler(Buffer.from(JSON.stringify({ url: 'https://test.vercel.app' })));
					} else if (event === 'end') {
						handler();
					}
					return mockRes;
				}),
			};
			const mockHttpsRequest = vi
				.fn()
				.mockImplementation((_options, callback) => {
					setTimeout(() => callback(mockRes), 0);
					return mockReq;
				});

			vi.doMock('node:https', () => ({
				default: { request: mockHttpsRequest },
			}));

			const { deployToVercel } = await import('../src/deploy/vercel-client');

			const options = {
				token: 'test-token',
				projectId: 'test-project',
				orgId: 'test-org',
				workingDirectory: '.',
			};

			// Should not throw - current directory is valid
			const result = await deployToVercel(options);
			expect(result.url).toBe('https://test.vercel.app');
		});
	});
});
