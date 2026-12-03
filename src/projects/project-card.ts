import { LinkResolver } from '../site/link-resolver.service';
import { PROJECT_PAGE_PREFIX } from '../site/site-routes';
import { Image } from '../site/site.types';
import { Project } from './project.types';
import { ProjectCardViewModel } from './projects.view';

/** Vignette importée par `npm run projects:import`. */
export function projectThumbnail(slug: string): Image {
  return {
    src: `/public/images/projects/${slug}.jpg`,
    width: 327,
    height: 271,
  };
}

/** Fiche détaillée d'un projet. */
export function projectPath(slug: string): string {
  return `${PROJECT_PAGE_PREFIX}${slug}/`;
}

export function toProjectCard(
  project: Project,
  links: LinkResolver,
): ProjectCardViewModel {
  return {
    title: project.title,
    href: links.resolve(projectPath(project.slug)),
    image: projectThumbnail(project.slug),
    inProgress: project.inProgress,
  };
}
