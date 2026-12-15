import { Injectable } from '@nestjs/common';
import { TeamStore } from '../team/team.store';
import { TeamMember } from '../team/team.types';
import { AdminIdentity } from './admin-auth.service';

/** Nom et portrait d'un compte dans l'administration. */
export interface AccountProfile {
  readonly name: string;
  /** Portrait de la page Équipe ; null : compte partagé, emblème du logo. */
  readonly photoSrc: string | null;
}

/**
 * Habille un compte avec la personne de l'équipe qui lui est associée. Un
 * compte sans personne (adresse partagée, vignette supprimée) garde le début
 * de son adresse comme nom.
 */
@Injectable()
export class AccountProfiles {
  constructor(private readonly team: TeamStore) {}

  /** Personnes associables à un compte, dans l'ordre de la page Équipe. */
  async members(): Promise<readonly TeamMember[]> {
    return (await this.team.get()).groups.flatMap((group) => group.members);
  }

  async describe<T extends AdminIdentity>(
    account: T,
  ): Promise<T & AccountProfile> {
    const members = await this.members();
    const member = members.find((item) => item.id === account.memberId);
    return {
      ...account,
      name: member?.name ?? account.email.split('@')[0],
      photoSrc: member?.photo.src ?? null,
    };
  }
}
