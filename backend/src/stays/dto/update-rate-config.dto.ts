import { IsNumber, IsInt, Min } from 'class-validator';

export class UpdateRateConfigDto {
  @IsNumber()
  @Min(0)
  pricePerHour: number;

  @IsInt()
  @Min(0)
  minimumMinutes: number;

  @IsInt()
  @Min(0)
  gracePeriodMinutes: number;
}
