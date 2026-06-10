import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class MailProducer {
  constructor(@InjectQueue('mail') private readonly mailQueue: Queue) {}

  enqueueWelcome() {
    return this.mailQueue.add('welcome', { to: 'a@b.c' });
  }
}
