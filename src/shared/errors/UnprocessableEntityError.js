import AppError from './AppError.js';

export default class UnprocessableEntityError extends AppError {
  constructor(message = 'Unprocessable Entity', details = null) {
    super(message, 422, details);
  }
}
