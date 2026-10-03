import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateOrderNotesDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
