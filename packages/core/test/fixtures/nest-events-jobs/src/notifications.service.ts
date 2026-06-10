import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class NotificationsService {
  constructor(private readonly events: EventEmitter2) {}

  notifySignup() {
    this.events.emit('user.created', { id: 1 });
  }
}
