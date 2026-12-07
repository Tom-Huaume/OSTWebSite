import { Inject, Injectable } from '@nestjs/common';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';
import { parseTeamData } from './team-data';
import { TEAM_CONTENT } from './team.content';
import { TeamData } from './team.types';

/**
 * Équipe affichée sur /equipe/, enregistrée dans <STORAGE_DIR>/team.json.
 * Au premier lancement, le fichier est créé à partir de l'équipe d'origine.
 * Une seule instance Node.js : le cache mémoire fait foi après lecture.
 */
@Injectable()
export class TeamStore {
  private readonly file: string;
  private readonly queue = new SerialQueue();
  private cache: TeamData | null = null;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.file = join(config.storageDir, 'team.json');
  }

  async get(): Promise<TeamData> {
    if (this.cache) return this.cache;
    return this.queue.run(async () => {
      if (this.cache) return this.cache;
      const json = await readJsonFile(this.file);
      this.cache =
        json === null ? TEAM_CONTENT.initialTeam : parseTeamData(json);
      return this.cache;
    });
  }

  /** Applique une modification et l'enregistre (une à la fois). */
  async update(edit: (data: TeamData) => TeamData): Promise<TeamData> {
    await this.get();
    return this.queue.run(async () => {
      const next = parseTeamData(edit(this.cache as TeamData));
      await writeJsonFile(this.file, next);
      this.cache = next;
      return next;
    });
  }
}
