import { Component, HostListener, Output, EventEmitter, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { PollService } from '../../../core/services/poll.service';

/** Represents a single selectable option for a question. */
export interface AnswerOption {
  /** A unique identifier letter (e.g., 'A', 'B') for the option. */
  key: string;
  /** The text content of the option. */
  text: string;
}

/** Represents a question within a poll, containing multiple answer options. */
export interface Question {
  /** The unique numeric ID for this question. */
  id: number;
  /** The text of the question itself. */
  text: string;
  /** Whether the user can select more than one option. */
  allowMultiple: boolean;
  /** The list of available options for this question. */
  options: AnswerOption[];
}

/**
 * Component for creating a new poll.
 * Handles form state, dynamic question/option addition, and submission to the backend.
 */
@Component({
  selector: 'app-poll-create',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './poll-create.component.html',
  styleUrl: './poll-create.component.scss'
})
export class PollCreateComponent implements OnDestroy {
  /** The title of the survey. */
  surveyName: string = '';
  /** The optional end date for the survey (YYYY-MM-DD format). */
  endDate: string = '';
  /** The selected category for the survey. */
  category: string = '';
  /** Additional description or context for the survey. */
  description: string = '';
  /** Tracks whether the custom category dropdown menu is open. */
  isCategoryOpen: boolean = false;
  /** Tracks whether the user has interacted with the category field. */
  isCategoryTouched: boolean = false;
  /** Tracks if a submission attempt has been made, used for validation styling. */
  submitted: boolean = false;
  /** Controls the visibility of the success/failure popup after submission. */
  showPublishPopup: boolean = false;
  /** Stores the backend ID of the newly created poll. */
  createdPollId: string | null = null;
  /** True while the survey is being saved, used to prevent double submissions. */
  isSubmitting: boolean = false;
  /** True if the last save attempt failed, used to show an error popup. */
  publishFailed: boolean = false;
  /** Handle of the auto-close timer for the success popup. */
  private autoCloseTimer: ReturnType<typeof setTimeout> | null = null;
  /** Counter for generating unique question IDs (never reused after deletion). */
  private nextQuestionId: number = 2;

  /** Event emitted when the create modal is closed without submitting. */
  @Output() closePopup = new EventEmitter<void>();
  
  /** Event emitted when a survey is successfully created, passing the new poll ID. */
  @Output() surveyCreated = new EventEmitter<string>();

  /** 
   * Gets the current date formatted as YYYY-MM-DD to enforce a minimum
   * selection date in the HTML date picker.
   */
  get minDate(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /** The list of predefined categories available for selection. */
  categories: string[] = [
    'Team Activities',
    'Health & Wellness',
    'Gaming & Entertainment',
    'Education & Learning',
    'Lifestyle & Preferences',
    'Technology & Innovation',
    'Workplace Culture'
  ];

  /** The dynamic list of questions being created. Initialized with one empty question. */
  questions: Question[] = [
    {
      id: 1,
      text: '',
      allowMultiple: false,
      options: [
        { key: 'A', text: '' },
        { key: 'B', text: '' }
      ]
    }
  ];

  constructor(private router: Router, private pollService: PollService) { }

  /** Clears any pending timers when the component is destroyed. */
  ngOnDestroy(): void {
    this.clearAutoCloseTimer();
  }

  /** True if an end date is set and lies before today. */
  get isEndDateInPast(): boolean {
    return !!this.endDate && this.endDate < this.minDate;
  }

  /**
   * Handles the cancel action. Closes the success popup if already published,
   * otherwise emits the event to close the entire modal.
   */
  onCancel(): void {
    if (this.createdPollId) {
      this.closePublishPopup();
    } else {
      this.closePopup.emit();
    }
  }

  /** Clears the survey title input. */
  clearSurveyName(): void {
    this.surveyName = '';
  }

  /** Clears the survey end date input. */
  clearEndDate(): void {
    this.endDate = '';
  }

  /** Clears the survey description input. */
  clearDescription(): void {
    this.description = '';
  }

  /**
   * Selects a category from the dropdown menu and closes the menu.
   * @param cat The category string to select.
   * @param event The mouse event to stop propagation.
   */
  selectCategory(cat: string, event: Event): void {
    event.stopPropagation();
    this.category = cat;
    this.isCategoryOpen = false;
    this.isCategoryTouched = true;
  }

  /**
   * Toggles the visibility state of the category dropdown menu.
   * @param event The mouse event to stop propagation.
   */
  toggleCategoryDropdown(event: Event): void {
    event.stopPropagation();
    this.isCategoryOpen = !this.isCategoryOpen;
    this.isCategoryTouched = true;
  }

  /**
   * Checks if the user has inputted any data into the form fields.
   * Used to warn the user before closing if there are unsaved changes.
   * @returns True if at least one field has input.
   */
  hasOtherFieldsFilled(): boolean {
    if (this.surveyName && this.surveyName.trim() !== '') return true;
    if (this.description && this.description.trim() !== '') return true;
    if (this.questions.some(q => (q.text && q.text.trim() !== '') || q.options.some(o => o.text && o.text.trim() !== ''))) return true;
    return false;
  }

  /** Closes the dropdown menu when clicking anywhere else in the document. */
  @HostListener('document:click')
  closeDropdown(): void {
    this.isCategoryOpen = false;
  }

  /** Adds a new, empty question block to the survey. */
  addQuestion(): void {
    this.questions.push({
      id: this.nextQuestionId++,
      text: '',
      allowMultiple: false,
      options: [
        { key: 'A', text: '' },
        { key: 'B', text: '' }
      ]
    });
  }

  /**
   * Removes a specific question block. If only one question remains,
   * it clears the contents instead of removing the block completely.
   * @param qIndex The index of the question to remove.
   */
  removeQuestion(qIndex: number): void {
    if (this.questions.length > 1) {
      this.questions.splice(qIndex, 1);
    } else {
      this.questions[0].text = '';
      this.questions[0].options = [
        { key: 'A', text: '' },
        { key: 'B', text: '' }
      ];
    }
  }

  /**
   * Adds a new answer option to a specific question (max 5 options).
   * @param question The question object to add an option to.
   */
  addAnswer(question: Question): void {
    if (question.options.length < 5) {
      const nextChar = String.fromCharCode(65 + question.options.length);
      question.options.push({
        key: nextChar,
        text: ''
      });
    }
  }

  /**
   * Removes a specific answer option from a question. Re-indexes the keys (A, B, C).
   * If only two options remain, it clears the text instead of removing the option.
   * @param question The question object containing the option.
   * @param aIndex The index of the option to remove.
   */
  removeAnswer(question: Question, aIndex: number): void {
    if (question.options.length > 2) {
      question.options.splice(aIndex, 1);
      question.options.forEach((opt, idx) => {
        opt.key = String.fromCharCode(65 + idx);
      });
    } else {
      question.options[aIndex].text = '';
    }
  }

  /**
   * Closes the success/failure popup and emits the appropriate event 
   * based on whether the creation was successful.
   */
  closePublishPopup(): void {
    this.clearAutoCloseTimer();
    if (!this.showPublishPopup) return;
    this.showPublishPopup = false;
    if (this.createdPollId) {
      this.surveyCreated.emit(this.createdPollId);
    } else {
      // Save failed: keep the form open so the user can retry.
      this.publishFailed = false;
    }
  }

  /** Cancels the auto-close timer of the success popup, if running. */
  private clearAutoCloseTimer(): void {
    if (this.autoCloseTimer) {
      clearTimeout(this.autoCloseTimer);
      this.autoCloseTimer = null;
    }
  }

  /**
   * Validates all required form fields before allowing submission.
   * @returns True if the form is fully valid.
   */
  isFormValid(): boolean {
    if (!this.surveyName || this.surveyName.trim() === '') return false;
    if (!this.category || this.category.trim() === '') return false;
    if (this.isEndDateInPast) return false;
    if (this.questions.length === 0) return false;

    for (const q of this.questions) {
      if (!q.text || q.text.trim() === '') return false;
      for (const opt of q.options) {
        if (!opt.text || opt.text.trim() === '') return false;
      }
    }
    return true;
  }

  /**
   * Initiates the survey publishing process. 
   * Sets submission state, validates, and triggers backend save.
   */
  async publishSurvey(): Promise<void> {
    if (this.isSubmitting || this.createdPollId) return;
    this.submitted = true;
    if (!this.isFormValid()) return;

    this.isSubmitting = true;
    try {
      const savedId = await this.saveToBackend();
      this.handleSaveResult(savedId);
    } finally {
      this.isSubmitting = false;
    }
  }

  /**
   * Formats the survey data and sends it to the Supabase backend.
   * @returns The generated Poll ID on success, or null on failure.
   */
  private async saveToBackend(): Promise<string | null> {
    const allOptions = this.questions.flatMap(q => q.options.map(o => o.text));
    const payload = JSON.stringify(this.questions);
    const dateStr = this.endDate ? '|||ENDDATE|||' + this.endDate : '';
    
    return this.pollService.api.savePollToSupabase({
      title: this.surveyName,
      description: this.description + dateStr + '|||JSON|||' + payload,
      category: this.category,
      options: allOptions
    });
  }

  /**
   * Handles the UI updates based on the result of the backend save operation.
   * @param savedId The returned ID if successful, or null if it failed.
   */
  private handleSaveResult(savedId: string | null): void {
    this.clearAutoCloseTimer();
    if (savedId) {
      this.createdPollId = savedId;
      this.publishFailed = false;
      this.showPublishPopup = true;
      this.autoCloseTimer = setTimeout(() => this.closePublishPopup(), 6000);
    } else {
      this.publishFailed = true;
      this.showPublishPopup = true;
    }
  }
}
