import type { Now } from '../domain/dates';

export interface ClockPort {
  now(): Now;
}
