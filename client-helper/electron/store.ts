import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, HelperConfig } from './types';

export class ConfigStore {
  private filePath: string;
  private config: HelperConfig;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'arena-helper-config.json');
    this.config = this.load();
  }

  private load(): HelperConfig {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<HelperConfig>;
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          banPriority: Array.isArray(parsed.banPriority)
            ? parsed.banPriority.filter((n): n is number => typeof n === 'number')
            : DEFAULT_CONFIG.banPriority,
          pickPriority: Array.isArray(parsed.pickPriority)
            ? parsed.pickPriority.filter((n): n is number => typeof n === 'number')
            : DEFAULT_CONFIG.pickPriority,
          squadMembers: Array.isArray(parsed.squadMembers)
            ? parsed.squadMembers.filter((s): s is string => typeof s === 'string')
            : DEFAULT_CONFIG.squadMembers,
          starredFriends: Array.isArray(parsed.starredFriends)
            ? parsed.starredFriends.filter((s): s is string => typeof s === 'string')
            : DEFAULT_CONFIG.starredFriends,
          autoAcceptInviteFriends: Array.isArray(parsed.autoAcceptInviteFriends)
            ? parsed.autoAcceptInviteFriends.filter(
                (s): s is string => typeof s === 'string'
              )
            : DEFAULT_CONFIG.autoAcceptInviteFriends,
          autoInviteFriends: Array.isArray(parsed.autoInviteFriends)
            ? parsed.autoInviteFriends.filter(
                (s): s is string => typeof s === 'string'
              )
            : DEFAULT_CONFIG.autoInviteFriends,
        };
      }
    } catch {
      // Fallback to default
    }
    return { ...DEFAULT_CONFIG };
  }

  get(): HelperConfig {
    return { ...this.config };
  }

  update(patch: Partial<HelperConfig>): HelperConfig {
    this.config = {
      ...this.config,
      ...patch,
    };
    this.save();
    return this.get();
  }

  private save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.config, null, 2), 'utf8');
    } catch {
      // Ignore write failures
    }
  }
}
