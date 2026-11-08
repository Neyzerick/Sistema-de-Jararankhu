import { IsInt, Max, Min } from 'class-validator';

export class UpdateItemFulfillmentDto {
  @IsInt() @Min(0) @Max(20) preparedRegularQuantity: number;
  @IsInt() @Min(0) @Max(20) preparedUpsizeQuantity: number;
  @IsInt() @Min(0) @Max(20) deliveredRegularQuantity: number;
  @IsInt() @Min(0) @Max(20) deliveredUpsizeQuantity: number;
}
