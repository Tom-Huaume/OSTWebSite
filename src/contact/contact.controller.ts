import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Ip,
  Post,
  Query,
  Render,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { SITE_ROUTES } from '../site/site-routes';
import { ContactService } from './contact.service';
import { ContactPageViewModel, FailedOutcome } from './contact.types';

const STATUS_BY_OUTCOME: Record<FailedOutcome['status'], HttpStatus> = {
  invalid: HttpStatus.BAD_REQUEST,
  'rate-limited': HttpStatus.TOO_MANY_REQUESTS,
  unavailable: HttpStatus.SERVICE_UNAVAILABLE,
  failed: HttpStatus.BAD_GATEWAY,
};

/** Paramètre ajouté après un envoi réussi (motif POST → redirection → GET). */
const SENT_QUERY = 'envoye';

@Controller('contact')
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Get()
  @Render('contact')
  show(@Query(SENT_QUERY) sent?: unknown): ContactPageViewModel {
    return this.contactService.getPage({ sent: sent === '1' });
  }

  @Post()
  async submit(
    @Body() body: unknown,
    @Ip() clientIp: string,
    @Res() response: Response,
  ): Promise<void> {
    const outcome = await this.contactService.submit(body, clientIp);
    if (outcome.status === 'sent') {
      response.redirect(
        HttpStatus.SEE_OTHER,
        `${SITE_ROUTES.contact}?${SENT_QUERY}=1`,
      );
      return;
    }
    response
      .status(STATUS_BY_OUTCOME[outcome.status])
      .render('contact', this.contactService.getPage({ sent: false, outcome }));
  }
}
