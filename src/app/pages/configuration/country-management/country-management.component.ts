import { TranslocoService, TranslocoModule } from '@ngneat/transloco';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CountryService } from 'src/app/core/services/country.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';

interface Country {
  id?: number;
  name: string;
  code: string;
}

@Component({
  selector: 'app-country-management',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslocoModule],
  templateUrl: './country-management.component.html',
  styleUrls: ['./country-management.component.scss'],
})
export class CountryManagementComponent implements OnInit {
  private readonly translocoService = inject(TranslocoService);
  countries: Country[] = [];
  countryForm: FormGroup;
  editingCountry: Country | null = null;
  loading = false;
  error: string | null = null;

  constructor(
    private fb: FormBuilder,
    private countryService: CountryService,
  ) {
    this.countryForm = this.fb.group({
      name: ['', Validators.required],
      code: ['', Validators.required],
    });
  }

  ngOnInit(): void {
    this.loadCountries();
  }

  loadCountries() {
    this.loading = true;
    this.countryService.getCountries().subscribe({
      next: (countries) => {
        this.countries = countries;
        this.loading = false;
      },
      error: () => {
        this.error = this.translocoService.translate('catalogs.loadError');
        this.loading = false;
      },
    });
  }

  submit() {
    if (this.countryForm.invalid) return;
    const country: Country = this.countryForm.value;
    this.loading = true;
    if (this.editingCountry) {
      this.countryService.updateCountry(this.editingCountry.id!, country).subscribe({
        next: () => {
          this.loadCountries();
          this.cancelEdit();
        },
        error: () => {
          this.error = this.translocoService.translate('catalogs.saveError');
          this.loading = false;
        },
      });
    } else {
      this.countryService.createCountry(country).subscribe({
        next: () => {
          this.loadCountries();
          this.countryForm.reset();
        },
        error: () => {
          this.error = this.translocoService.translate('catalogs.saveError');
          this.loading = false;
        },
      });
    }
  }

  edit(country: Country) {
    this.editingCountry = country;
    this.countryForm.patchValue(country);
  }

  cancelEdit() {
    this.editingCountry = null;
    this.countryForm.reset();
  }
}
