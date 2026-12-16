import { LinkResolver } from '../site/link-resolver.service';
import { PROJECT_PAGE_PREFIX } from '../site/site-routes';
import { Image } from '../site/site.types';
import { imageUrl } from './project-images';
import { Project } from './project.types';
import { ProjectCardViewModel } from './projects.view';

/** Vignette 327×271 d'un projet. */
export function projectThumbnail(project: Project): Image {
  return {
    src: imageUrl(project.thumbnail),
    width: 327,
    height: 271,
  };
}

/** Aperçu d'un projet, même masqué (administrateurs connectés). */
export function projectPreviewPath(slug: string): string {
  return `/admin/projets/${slug}/apercu`;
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
    image: projectThumbnail(project),
    inProgress: project.inProgress,
  };
}
