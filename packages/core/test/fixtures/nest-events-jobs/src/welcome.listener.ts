import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

@Injectable()
export class WelcomeListener {
  @OnEvent('user.created')
  handleUserCreated() {
    return 'send welcome email';
  }
}
