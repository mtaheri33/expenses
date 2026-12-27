// This handles requests for the /api/import resource.

import { ImportMode } from '../../constants.js';
import express from 'express';
import { requireUser } from '../middleware.js';
import expenses from '../mongoose/expenses.js';
import {
  parseImportFileContents,
  checkStringInput,
  checkAmountInput,
  checkCategoriesInput,
} from '../../utilities.js';

const router = express.Router();

async function importPreview(parsedFileContents, userId) {
  const previewExpenses = [];
  for (let i = 0; i < parsedFileContents.length; i++) {
    const parsedRow = parsedFileContents[i];
    const expense = expenses.createWithoutSave(
      parsedRow.date,
      checkStringInput(parsedRow.description),
      checkAmountInput(parsedRow.amount),
      checkCategoriesInput(parsedRow.categories),
      userId,
    );
    if (!(await expense.valid())) {
      return i + 2;
    }
    previewExpenses.push(expense);
  }
  return previewExpenses;
}

async function importSave(parsedFileContents, userId) {
  const documents = parsedFileContents.map((parsedRow) => {
    return {
      date: parsedRow.date,
      description: checkStringInput(parsedRow.description),
      amount: checkAmountInput(parsedRow.amount),
      categories: checkCategoriesInput(parsedRow.categories),
      user: userId,
    };
  });
  await expenses.createManyWithSave(documents);
}

router.post('/', requireUser, async (req, res, next) => {
  try {
    const parsedFileContents = parseImportFileContents(req.body.fileContents);
    if (Number.isInteger(parsedFileContents)) {
      return res.status(400).send(parsedFileContents);
    }
    if (req.query.mode === ImportMode.PREVIEW) {
      const previewExpenses = await importPreview(parsedFileContents, req.user._id);
      if (Number.isInteger(previewExpenses)) {
        return res.status(400).send(previewExpenses);
      }
      return res.status(200).json(previewExpenses.map((expense) => expense.objectForJson()));
    } else if (req.query.mode === ImportMode.SAVE) {
      await importSave(parsedFileContents, req.user._id);
      return res.status(201).send();
    }
    return res.status(422).send();
  } catch (error) {
    next(error);
  }
});

export default router;
